const { supabase, supabaseAdmin } = require('../config/supabase');
const crypto = require('crypto');
const { startStaleOrderSweep, getOwnHeldStock } = require('../services/unpaidOrders');
const { createNotification } = require('../services/notifications');

const BUCKET_IMAGES = 'product-images';

// ============================================================
// UTILITY: Generate Slug
// ============================================================

const generateSlug = (name) => {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
};

// ============================================================
// CATEGORIES
// ============================================================

const getCategories = async (req, res) => {
  try {
    const { data: categories, error } = await supabaseAdmin
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order');

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ categories: categories || [] });
  } catch (err) {
    console.error('Get categories error:', err);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
};

const getCategoryBySlug = async (req, res) => {
  try {
    const { slug } = req.params;

    const { data: category, error } = await supabaseAdmin
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .single();

    if (error || !category) {
      return res.status(404).json({ error: 'Category not found' });
    }

    res.json({ category });
  } catch (err) {
    console.error('Get category error:', err);
    res.status(500).json({ error: 'Failed to fetch category' });
  }
};

// ============================================================
// LISTINGS - PUBLIC
// ============================================================

const getListings = async (req, res) => {
  try {
    startStaleOrderSweep();
    const {
      page = 1, limit = 20, search = '', category = '',
      minPrice, maxPrice, condition, sort = 'newest',
      city = '', seller, business, featured,
    } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabaseAdmin
      .from('listings')
      .select(`
        id, title, slug, description, price, original_price, unit,
        quantity_available, condition, material_type, status,
        is_featured, view_count, sold_count, city,
        rating_avg, rating_count,
        created_at, published_at,
        category:categories(id, name, slug, icon),
        seller:profiles(id, first_name, last_name, avatar_url),
        business:businesses(id, name, slug, logo_url, city),
        listing_images(id, image_url, alt_text, is_primary, sort_order)
      `, { count: 'exact' })
      .eq('status', 'active');

    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,material_type.ilike.%${search}%`);
    }

    if (category) {
      query = query.eq('category_id', category);
    }

    if (minPrice) {
      query = query.gte('price', parseFloat(minPrice));
    }

    if (maxPrice) {
      query = query.lte('price', parseFloat(maxPrice));
    }

    if (condition) {
      query = query.eq('condition', condition);
    }

    if (city) {
      query = query.ilike('city', `%${city}%`);
    }

    if (seller) {
      query = query.eq('seller_id', seller);
    }

    if (business) {
      query = query.eq('business_id', business);
    }

    if (featured === 'true') {
      query = query.eq('is_featured', true);
    }

    let orderConfig;
    switch (sort) {
      case 'price_asc':
        orderConfig = { column: 'price', ascending: true };
        break;
      case 'price_desc':
        orderConfig = { column: 'price', ascending: false };
        break;
      case 'popular':
        orderConfig = { column: 'view_count', ascending: false };
        break;
      case 'rating':
        orderConfig = { column: 'rating_avg', ascending: false };
        break;
      case 'oldest':
        orderConfig = { column: 'created_at', ascending: true };
        break;
      default:
        orderConfig = { column: 'created_at', ascending: false };
    }

    const { data: listings, count, error } = await query
      .order(orderConfig.column, { ascending: orderConfig.ascending })
      .range(offset, offset + parseInt(limit) - 1);

    if (error) {
      console.error('Supabase error (getListings):', error);
      return res.status(400).json({ error: error.message });
    }

    const enriched = (listings || []).map(l => ({
      ...l,
      primary_image: (l.listing_images || []).find(img => img.is_primary)?.image_url
        || (l.listing_images || [])[0]?.image_url
        || null,
      image_count: (l.listing_images || []).length,
    }));

    res.json({
      listings: enriched,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('Get listings error:', err);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
};

// ============================================================
// LISTINGS - RECOMMENDED (smart fallback mix)
// ============================================================

const LISTING_CARD_SELECT = `
  id, title, slug, description, price, original_price, unit,
  quantity_available, condition, material_type, status,
  is_featured, view_count, sold_count, city,
  rating_avg, rating_count,
  created_at, published_at,
  category:categories(id, name, slug, icon),
  seller:profiles(id, first_name, last_name, avatar_url),
  business:businesses(id, name, slug, logo_url, city),
  listing_images(id, image_url, alt_text, is_primary, sort_order)
`;

// Inner join on the seller so listings from suspended or deleted accounts are never recommended
const RECOMMENDED_CARD_SELECT = LISTING_CARD_SELECT.replace('seller:profiles(', 'seller:profiles!inner(');

const enrichListings = (listings) =>
  (listings || []).map(l => ({
    ...l,
    primary_image: (l.listing_images || []).find(img => img.is_primary)?.image_url
      || (l.listing_images || [])[0]?.image_url
      || null,
    image_count: (l.listing_images || []).length,
  }));

const getRecommendedListings = async (req, res) => {
  try {
    const { limit = 8 } = req.query;
    const limitNum = Math.min(Math.max(parseInt(limit) || 8, 1), 24);
    const userId = req.user?.id || null;

    // Material values are interpolated into PostgREST .or() filters —
    // strip characters that would break the filter grammar.
    const sanitize = (v) => String(v).replace(/[,()%"]/g, ' ').trim();
    const materialFilter = (values) =>
      values
        .map(sanitize)
        .filter((v) => v.length >= 2)
        .map((m) => `material_type.ilike.%${m}%`)
        .join(',');

    let personalized = [];
    const purchasedIds = new Set();

    // Build affinity from past orders + drop-off materials
    if (userId) {
      try {
        const { data: orders } = await supabaseAdmin
          .from('orders')
          .select('id')
          .eq('buyer_id', userId)
          .order('created_at', { ascending: false })
          .limit(50);

        const orderIds = (orders || []).map(o => o.id);
        if (orderIds.length > 0) {
          const { data: items } = await supabaseAdmin
            .from('order_items')
            .select('listing_id')
            .in('order_id', orderIds);

          const listingIds = [...new Set((items || []).map(i => i.listing_id).filter(Boolean))];
          listingIds.forEach(id => purchasedIds.add(id));

          if (listingIds.length > 0) {
            const { data: bought } = await supabaseAdmin
              .from('listings')
              .select('category_id, material_type')
              .in('id', listingIds);

            const categoryIds = [...new Set((bought || []).map(l => l.category_id).filter(Boolean))];
            const materials = [
              ...new Set((bought || []).map(l => l.material_type).filter(Boolean)),
            ].slice(0, 10);

            if (categoryIds.length > 0) {
              const { data: byCategory } = await supabaseAdmin
                .from('listings')
                .select(RECOMMENDED_CARD_SELECT)
                .eq('status', 'active')
                .eq('seller.is_active', true)
                .in('category_id', categoryIds)
                .order('rating_avg', { ascending: false })
                .range(0, limitNum * 3 - 1);
              personalized = personalized.concat(byCategory || []);
            }

            if (materials.length > 0) {
              const filter = materialFilter(materials);
              if (filter) {
                const { data: byMaterial } = await supabaseAdmin
                  .from('listings')
                  .select(RECOMMENDED_CARD_SELECT)
                  .eq('status', 'active')
                  .eq('seller.is_active', true)
                  .or(filter)
                  .order('rating_avg', { ascending: false })
                  .range(0, limitNum * 2 - 1);
                personalized = personalized.concat(byMaterial || []);
              }
            }
          }
        }

        // Drop-off material affinity
        const { data: dropOffs } = await supabaseAdmin
          .from('drop_offs')
          .select('drop_off_items(material_name)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(20);

        const dropOffMaterials = [
          ...new Set(
            (dropOffs || [])
              .flatMap(d => d.drop_off_items || [])
              .map(i => i.material_name)
              .filter(Boolean)
          ),
        ].slice(0, 8);

        if (dropOffMaterials.length > 0) {
          const filter = materialFilter(dropOffMaterials);
          if (filter) {
            const { data: byDropOff } = await supabaseAdmin
              .from('listings')
              .select(RECOMMENDED_CARD_SELECT)
              .eq('status', 'active')
              .eq('seller.is_active', true)
              .or(filter)
              .order('rating_avg', { ascending: false })
              .range(0, limitNum * 2 - 1);
            personalized = personalized.concat(byDropOff || []);
          }
        }
      } catch (affinityErr) {
        console.error('Recommendation affinity error (falling back):', affinityErr.message);
        personalized = [];
      }
    }

    // Dedupe personalized, drop purchased items
    const seen = new Set();
    personalized = personalized.filter(l => {
      if (purchasedIds.has(l.id) || seen.has(l.id)) return false;
      seen.add(l.id);
      return true;
    });

    const recommendations = personalized.slice(0, limitNum);
    const isPersonalized = recommendations.length > 0;

    // Fallback fill: top rated then newest
    if (recommendations.length < limitNum) {
      const excluded = [...seen];
      let fillQuery = supabaseAdmin
        .from('listings')
        .select(RECOMMENDED_CARD_SELECT)
        .eq('status', 'active')
        .eq('seller.is_active', true);
      if (excluded.length > 0) {
        fillQuery = fillQuery.not('id', 'in', `(${excluded.join(',')})`);
      }

      const { data: topRated } = await fillQuery
        .order('rating_avg', { ascending: false })
        .range(0, limitNum * 2 - 1);

      const fillSeen = new Set(excluded);
      (topRated || []).forEach(l => {
        if (recommendations.length < limitNum && !fillSeen.has(l.id)) {
          recommendations.push(l);
          fillSeen.add(l.id);
        }
      });

      if (recommendations.length < limitNum) {
        let newQuery = supabaseAdmin
          .from('listings')
          .select(RECOMMENDED_CARD_SELECT)
          .eq('status', 'active')
          .eq('seller.is_active', true);
        if (fillSeen.size > 0) {
          newQuery = newQuery.not('id', 'in', `(${[...fillSeen].join(',')})`);
        }

        const { data: newest } = await newQuery
          .order('created_at', { ascending: false })
          .range(0, limitNum - 1);

        (newest || []).forEach(l => {
          if (recommendations.length < limitNum) {
            recommendations.push(l);
          }
        });
      }
    }

    res.json({
      listings: enrichListings(recommendations),
      personalized: isPersonalized,
    });
  } catch (err) {
    console.error('Get recommended listings error:', err);
    res.status(500).json({ error: 'Failed to fetch recommendations' });
  }
};

// { quantity, order_id } the viewer's own unpaid order is holding of this listing, or null.
// Lets the product page say "finish paying" instead of "out of stock".
const getViewerHold = async (viewer, listingId) =>
  (viewer ? (await getOwnHeldStock(viewer.id)).get(listingId) : null) || null;

const getListingBySlug = async (req, res) => {
  try {
    startStaleOrderSweep();
    const { slug } = req.params;

    const { data: listing, error } = await supabaseAdmin
      .from('listings')
      .select(`
        *,
        category:categories(id, name, slug, icon),
        seller:profiles(id, first_name, last_name, avatar_url, city),
        business:businesses(id, name, slug, logo_url, address, city, phone, email, rating_avg, rating_count),
        listing_images(id, image_url, alt_text, is_primary, sort_order)
      `)
      .eq('slug', slug)
      .single();

    if (error || !listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    // Only live listings are public; sellers and admins may open their own or moderate others.
    const viewer = req.user;
    const canSeeUnpublished = viewer && (viewer.profile?.role === 'admin' || viewer.id === listing.seller_id);
    if (listing.status !== 'active' && !canSeeUnpublished) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    // Increment view count (live listings only)
    if (listing.status === 'active') {
      await supabaseAdmin
        .from('listings')
        .update({ view_count: (listing.view_count || 0) + 1 })
        .eq('id', listing.id);
    }

    const sortedImages = (listing.listing_images || [])
      .sort((a, b) => a.sort_order - b.sort_order);

    res.json({
      listing: {
        ...listing,
        listing_images: sortedImages,
        viewer_hold: await getViewerHold(viewer, listing.id),
        view_count: (listing.view_count || 0) + (listing.status === 'active' ? 1 : 0),
      },
    });
  } catch (err) {
    console.error('Get listing by slug error:', err);
    res.status(500).json({ error: 'Failed to fetch listing' });
  }
};

const getListingById = async (req, res) => {
  try {
    startStaleOrderSweep();
    const { id } = req.params;

    const { data: listing, error } = await supabaseAdmin
      .from('listings')
      .select(`
        *,
        category:categories(id, name, slug, icon),
        seller:profiles(id, first_name, last_name, avatar_url, city),
        business:businesses(id, name, slug, logo_url, address, city, phone, email, rating_avg, rating_count),
        listing_images(id, image_url, alt_text, is_primary, sort_order)
      `)
      .eq('id', id)
      .single();

    if (error || !listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    // Only live listings are public; sellers and admins may preview their own drafts.
    const viewer = req.user;
    const canSeeUnpublished = viewer && (viewer.profile?.role === 'admin' || viewer.id === listing.seller_id);
    if (listing.status !== 'active' && !canSeeUnpublished) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const sortedImages = (listing.listing_images || [])
      .sort((a, b) => a.sort_order - b.sort_order);

    res.json({
      listing: {
        ...listing,
        listing_images: sortedImages,
        viewer_hold: await getViewerHold(viewer, listing.id),
      },
    });
  } catch (err) {
    console.error('Get listing by id error:', err);
    res.status(500).json({ error: 'Failed to fetch listing' });
  }
};

// ============================================================
// LISTINGS - SELLER CRUD
// ============================================================

const createListing = async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      title, description, price, originalPrice, unit,
      quantityAvailable, condition, materialType, weightKg,
      categoryId, businessId, city, latitude, longitude,
    } = req.body;

    if (!title || !description || price == null || !categoryId) {
      return res.status(400).json({
        error: 'Title, description, price, and category are required',
      });
    }

    // Auto-assign business if not provided and user owns a business
    let resolvedBusinessId = businessId || null;
    if (!resolvedBusinessId) {
      const { data: myBusiness } = await supabaseAdmin
        .from('businesses')
        .select('id')
        .eq('owner_id', userId)
        .eq('status', 'approved')
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      if (myBusiness) {
        resolvedBusinessId = myBusiness.id;
      }
    }

    const slug = generateSlug(title);

    const { data: listing, error: insertError } = await supabaseAdmin
      .from('listings')
      .insert({
        seller_id: userId,
        business_id: resolvedBusinessId,
        category_id: categoryId,
        title: title.trim(),
        slug,
        description: description.trim(),
        price: parseFloat(price),
        original_price: originalPrice ? parseFloat(originalPrice) : null,
        unit: unit || 'piece',
        quantity_available: parseInt(quantityAvailable) || 1,
        condition: condition || 'new',
        material_type: materialType?.trim() || null,
        weight_kg: weightKg ? parseFloat(weightKg) : null,
        status: 'draft',
        city: city?.trim() || null,
        latitude: latitude || null,
        longitude: longitude || null,
      })
      .select()
      .single();

    if (insertError) {
      console.error('Create listing error:', insertError);
      return res.status(400).json({ error: insertError.message });
    }

    res.status(201).json({
      message: 'Listing created successfully',
      listing,
    });
  } catch (err) {
    console.error('Create listing error:', err);
    res.status(500).json({ error: 'Failed to create listing' });
  }
};

const notifyAdminsOfSubmission = async (title) => {
  const { data: admins } = await supabaseAdmin.from('profiles').select('id').eq('role', 'admin');
  for (const admin of admins || []) {
    await createNotification({
      userId: admin.id,
      type: 'system',
      title: 'Listing waiting for approval',
      body: `"${title}" was submitted and needs review.`,
      data: { link: '/admin/listings' },
    });
  }
};

// What an admin approves: what the item is. Changing any of these on a live listing sends it
// back for review. Price and stock can change freely.
const REVIEWED_FIELDS = ['title', 'description', 'category_id', 'condition', 'material_type'];

const updateListing = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select(`id, seller_id, status, ${REVIEWED_FIELDS.join(', ')}`)
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (existing.seller_id !== userId && req.user.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this listing' });
    }

    const {
      title, description, price, originalPrice, unit,
      quantityAvailable, condition, materialType, weightKg,
      categoryId, city, latitude, longitude,
    } = req.body;

    const updates = {};
    if (title !== undefined) updates.title = title.trim();
    if (description !== undefined) updates.description = description.trim();
    if (price !== undefined) updates.price = parseFloat(price);
    if (originalPrice !== undefined) updates.original_price = originalPrice ? parseFloat(originalPrice) : null;
    if (unit !== undefined) updates.unit = unit;
    if (quantityAvailable !== undefined) updates.quantity_available = parseInt(quantityAvailable);
    if (condition !== undefined) updates.condition = condition;
    if (materialType !== undefined) updates.material_type = materialType?.trim() || null;
    if (weightKg !== undefined) updates.weight_kg = weightKg ? parseFloat(weightKg) : null;
    if (categoryId !== undefined) updates.category_id = categoryId;
    if (city !== undefined) updates.city = city?.trim() || null;
    if (latitude !== undefined) updates.latitude = latitude;
    if (longitude !== undefined) updates.longitude = longitude;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    const needsReview = existing.status === 'active'
      && req.user.profile.role !== 'admin'
      && REVIEWED_FIELDS.some((field) => updates[field] !== undefined && (updates[field] || null) !== (existing[field] || null));
    if (needsReview) {
      updates.status = 'pending';
      updates.moderation_note = null;
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('listings')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      return res.status(400).json({ error: updateError.message });
    }

    if (needsReview) await notifyAdminsOfSubmission(updated.title);

    res.json({ listing: updated, needsReview });
  } catch (err) {
    console.error('Update listing error:', err);
    res.status(500).json({ error: 'Failed to update listing' });
  }
};

const deleteListing = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select('id, seller_id, status')
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (existing.seller_id !== userId && req.user.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this listing' });
    }

    const { error } = await supabaseAdmin
      .from('listings')
      .update({ status: 'archived' })
      .eq('id', id);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ message: 'Listing deleted successfully' });
  } catch (err) {
    console.error('Delete listing error:', err);
    res.status(500).json({ error: 'Failed to delete listing' });
  }
};

const publishListing = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select('id, seller_id, status')
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (existing.seller_id !== userId && req.user.profile.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (!['draft', 'rejected'].includes(existing.status)) {
      return res.status(400).json({ error: `This listing is already ${existing.status}` });
    }

    // Sellers' listings wait for admin approval; an admin publishing goes live directly.
    const isAdmin = req.user.profile.role === 'admin';
    const { data: updated, error } = await supabaseAdmin
      .from('listings')
      .update(isAdmin
        ? { status: 'active', published_at: new Date().toISOString(), moderation_note: null }
        : { status: 'pending', moderation_note: null })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    if (!isAdmin) {
      await notifyAdminsOfSubmission(updated.title);
    }

    res.json({
      message: isAdmin ? 'Listing published' : 'Listing submitted for approval',
      listing: updated,
    });
  } catch (err) {
    console.error('Publish listing error:', err);
    res.status(500).json({ error: 'Failed to publish listing' });
  }
};

const getMyListings = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20, status = '' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabaseAdmin
      .from('listings')
      .select(`
        *,
        category:categories(id, name, slug),
        listing_images(id, image_url, is_primary, sort_order)
      `, { count: 'exact' })
      .eq('seller_id', userId);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: listings, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    const enriched = (listings || []).map(l => ({
      ...l,
      primary_image: (l.listing_images || []).find(img => img.is_primary)?.image_url
        || (l.listing_images || [])[0]?.image_url
        || null,
    }));

    res.json({
      listings: enriched,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('Get my listings error:', err);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
};

// ============================================================
// LISTING IMAGES
// ============================================================

const uploadListingImage = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select('id, title, seller_id, status')
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (existing.seller_id !== userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const file = req.file;
    const ext = file.originalname.split('.').pop();
    const filePath = `listings/${id}/${Date.now()}.${ext}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from(BUCKET_IMAGES)
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        upsert: false,
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return res.status(400).json({ error: 'Failed to upload image' });
    }

    const { data: urlData } = supabaseAdmin.storage
      .from(BUCKET_IMAGES)
      .getPublicUrl(filePath);

    const { count: imageCount } = await supabaseAdmin
      .from('listing_images')
      .select('*', { count: 'exact', head: true })
      .eq('listing_id', id);

    // A new photo on a live listing needs review as well. Take the listing out of the
    // marketplace before the photo is attached, so it is never public unreviewed.
    const needsReview = existing.status === 'active' && req.user.profile.role !== 'admin';
    if (needsReview) {
      const { error: reviewError } = await supabaseAdmin
        .from('listings')
        .update({ status: 'pending', moderation_note: null })
        .eq('id', id);
      if (reviewError) {
        await supabaseAdmin.storage.from(BUCKET_IMAGES).remove([filePath]);
        return res.status(400).json({ error: 'Failed to upload image' });
      }
      await notifyAdminsOfSubmission(existing.title);
    }

    const { data: image, error: insertError } = await supabaseAdmin
      .from('listing_images')
      .insert({
        listing_id: id,
        image_url: urlData.publicUrl,
        alt_text: file.originalname,
        sort_order: imageCount || 0,
        is_primary: (imageCount || 0) === 0,
      })
      .select()
      .single();

    if (insertError) {
      return res.status(400).json({ error: insertError.message });
    }

    res.status(201).json({
      message: 'Image uploaded successfully',
      image,
      needsReview,
    });
  } catch (err) {
    console.error('Upload listing image error:', err);
    res.status(500).json({ error: 'Failed to upload image' });
  }
};

const deleteListingImage = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id, imageId } = req.params;

    const { data: listing } = await supabaseAdmin
      .from('listings')
      .select('seller_id')
      .eq('id', id)
      .single();

    if (!listing || listing.seller_id !== userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const { data: image } = await supabaseAdmin
      .from('listing_images')
      .select('*')
      .eq('id', imageId)
      .eq('listing_id', id)
      .single();

    if (!image) {
      return res.status(404).json({ error: 'Image not found' });
    }

    const urlParts = image.image_url.split('/');
    const bucketIndex = urlParts.indexOf(BUCKET_IMAGES);
    if (bucketIndex !== -1) {
      const filePath = urlParts.slice(bucketIndex + 1).join('/');
      await supabaseAdmin.storage.from(BUCKET_IMAGES).remove([filePath]);
    }

    await supabaseAdmin.from('listing_images').delete().eq('id', imageId);

    if (image.is_primary) {
      const { data: nextImage } = await supabaseAdmin
        .from('listing_images')
        .select('id')
        .eq('listing_id', id)
        .order('sort_order')
        .limit(1)
        .single();

      if (nextImage) {
        await supabaseAdmin
          .from('listing_images')
          .update({ is_primary: true })
          .eq('id', nextImage.id);
      }
    }

    res.json({ message: 'Image deleted successfully' });
  } catch (err) {
    console.error('Delete listing image error:', err);
    res.status(500).json({ error: 'Failed to delete image' });
  }
};

// ============================================================
// SHOPPING CART
// ============================================================

const getCart = async (req, res) => {
  try {
    const userId = req.user.id;

    const { data: items, error } = await supabaseAdmin
      .from('cart_items')
      .select(`
        id, quantity, added_at,
        listing:listings(
          id, title, slug, price, unit, quantity_available, status,
          seller:profiles(id, first_name, last_name),
          business:businesses(id, name, slug, address, latitude, longitude, logo_url),
          listing_images(image_url, is_primary, sort_order)
        )
      `)
      .eq('user_id', userId)
      .order('added_at', { ascending: false });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    // Stock this buyer's own unpaid orders are holding is still available to them
    const ownHeld = (items || []).length > 0 ? await getOwnHeldStock(userId) : new Map();

    const enriched = (items || []).map(item => {
      const listing = item.listing || {};
      const images = listing.listing_images || [];
      const primaryImage = images.find(img => img.is_primary)?.image_url
        || images.sort((a, b) => a.sort_order - b.sort_order)[0]?.image_url
        || null;

      return {
        ...item,
        listing: {
          ...listing,
          quantity_available: (listing.quantity_available || 0) + (ownHeld.get(listing.id)?.quantity || 0),
          primary_image: primaryImage,
          listing_images: undefined,
        },
      };
    });

    const subtotal = enriched.reduce((sum, item) => {
      if (item.listing?.status === 'active') {
        return sum + (parseFloat(item.listing.price) * item.quantity);
      }
      return sum;
    }, 0);

    const itemCount = enriched.reduce((sum, item) => {
      if (item.listing?.status === 'active') {
        return sum + item.quantity;
      }
      return sum;
    }, 0);

    res.json({
      items: enriched,
      subtotal: Math.round(subtotal * 100) / 100,
      itemCount,
    });
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({ error: 'Failed to fetch cart' });
  }
};

const addToCart = async (req, res) => {
  try {
    startStaleOrderSweep();
    const userId = req.user.id;
    const { listingId, quantity = 1 } = req.body;

    if (!listingId) {
      return res.status(400).json({ error: 'Listing ID is required' });
    }

    const qty = parseInt(quantity);
    if (qty < 1) {
      return res.status(400).json({ error: 'Quantity must be at least 1' });
    }

    const { data: listing } = await supabaseAdmin
      .from('listings')
      .select('id, status, quantity_available, seller_id')
      .eq('id', listingId)
      .single();

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    if (listing.status !== 'active') {
      return res.status(400).json({ error: 'This item is no longer available.' });
    }

    if (listing.seller_id === userId) {
      return res.status(400).json({ error: 'You cannot add your own listing to your cart.' });
    }

    // Stock held by the buyer's own unpaid order counts: checking out again replaces that order.
    const available = listing.quantity_available
      + ((await getOwnHeldStock(userId)).get(listingId)?.quantity || 0);

    if (available < 1) {
      return res.status(400).json({ error: 'This item is out of stock.' });
    }

    if (qty > available) {
      return res.status(400).json({ error: `Only ${available} left in stock.` });
    }

    const { data: existingItem } = await supabaseAdmin
      .from('cart_items')
      .select('id, quantity')
      .eq('user_id', userId)
      .eq('listing_id', listingId)
      .single();

    let cartItem;

    if (existingItem) {
      const newQty = existingItem.quantity + qty;
      if (newQty > available) {
        return res.status(400).json({
          error: `You already have ${existingItem.quantity} in your cart. Only ${available} left in stock.`,
        });
      }

      const { data: updated, error: updateError } = await supabaseAdmin
        .from('cart_items')
        .update({ quantity: newQty })
        .eq('id', existingItem.id)
        .select()
        .single();

      if (updateError) {
        return res.status(400).json({ error: updateError.message });
      }
      cartItem = updated;
    } else {
      const { data: inserted, error: insertError } = await supabaseAdmin
        .from('cart_items')
        .insert({
          user_id: userId,
          listing_id: listingId,
          quantity: qty,
        })
        .select()
        .single();

      if (insertError) {
        return res.status(400).json({ error: insertError.message });
      }
      cartItem = inserted;
    }

    res.status(201).json({
      message: 'Item added to cart',
      cartItem,
    });
  } catch (err) {
    console.error('Add to cart error:', err);
    res.status(500).json({ error: 'Failed to add item to cart' });
  }
};

const updateCartItem = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { quantity } = req.body;

    if (quantity == null || parseInt(quantity) < 1) {
      return res.status(400).json({ error: 'Valid quantity is required' });
    }

    const qty = parseInt(quantity);

    const { data: cartItem } = await supabaseAdmin
      .from('cart_items')
      .select('id, listing_id')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (!cartItem) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    const { data: listing } = await supabaseAdmin
      .from('listings')
      .select('quantity_available')
      .eq('id', cartItem.listing_id)
      .single();

    const available = (listing?.quantity_available || 0)
      + ((await getOwnHeldStock(userId)).get(cartItem.listing_id)?.quantity || 0);

    if (qty > available) {
      return res.status(400).json({ error: 'Not enough quantity available' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('cart_items')
      .update({ quantity: qty })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ cartItem: updated });
  } catch (err) {
    console.error('Update cart item error:', err);
    res.status(500).json({ error: 'Failed to update cart item' });
  }
};

const removeFromCart = async (req, res) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;

    const { data: cartItem } = await supabaseAdmin
      .from('cart_items')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (!cartItem) {
      return res.status(404).json({ error: 'Cart item not found' });
    }

    const { error } = await supabaseAdmin
      .from('cart_items')
      .delete()
      .eq('id', id);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ message: 'Item removed from cart' });
  } catch (err) {
    console.error('Remove from cart error:', err);
    res.status(500).json({ error: 'Failed to remove item from cart' });
  }
};

const clearCart = async (req, res) => {
  try {
    const userId = req.user.id;

    const { error } = await supabaseAdmin
      .from('cart_items')
      .delete()
      .eq('user_id', userId);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ message: 'Cart cleared' });
  } catch (err) {
    console.error('Clear cart error:', err);
    res.status(500).json({ error: 'Failed to clear cart' });
  }
};

const getCartCount = async (req, res) => {
  try {
    const userId = req.user.id;

    const { count, error } = await supabaseAdmin
      .from('cart_items')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.json({ count: count || 0 });
  } catch (err) {
    console.error('Get cart count error:', err);
    res.status(500).json({ error: 'Failed to get cart count' });
  }
};

// ============================================================
// LISTINGS - ADMIN MODERATION
// ============================================================

const logListingAudit = async (adminId, action, targetId, details = {}) => {
  try {
    await supabaseAdmin.from('admin_audit_log').insert({
      admin_id: adminId,
      action,
      target_id: targetId,
      target_type: 'listing',
      details,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
};

const getAdminListings = async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '', status = '', flagged = '' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = supabaseAdmin
      .from('listings')
      .select(`
        id, title, slug, price, unit, status, city, is_featured, created_at, moderation_note,
        category:categories(id, name),
        seller:profiles(id, first_name, last_name),
        business:businesses(id, name),
        listing_images(id, image_url, is_primary, sort_order)
      `, { count: 'exact' });

    // Reported-only moderation view: restrict to listings with >= 1 report
    if (flagged === 'true') {
      const { data: reported } = await supabaseAdmin
        .from('reports')
        .select('target_id')
        .eq('target_type', 'listing');
      const reportedIds = [...new Set((reported || []).map(r => r.target_id).filter(Boolean))];

      if (reportedIds.length === 0) {
        return res.json({
          listings: [],
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            pages: 0,
          },
        });
      }
      query = query.in('id', reportedIds);
    }

    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);
    }

    if (status) {
      query = query.eq('status', status);
    }

    const { data: listings, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(limit) - 1);

    if (error) {
      console.error('Get admin listings error:', error);
      return res.status(400).json({ error: error.message });
    }

    const ids = (listings || []).map(l => l.id);
    const reportCounts = {};
    if (ids.length > 0) {
      const { data: reports } = await supabaseAdmin
        .from('reports')
        .select('target_id')
        .eq('target_type', 'listing')
        .in('target_id', ids);
      (reports || []).forEach(r => {
        reportCounts[r.target_id] = (reportCounts[r.target_id] || 0) + 1;
      });
    }

    const enriched = (listings || []).map(l => ({
      ...l,
      primary_image: (l.listing_images || []).find(img => img.is_primary)?.image_url
        || (l.listing_images || [])[0]?.image_url
        || null,
      report_count: reportCounts[l.id] || 0,
      listing_images: undefined,
    }));

    res.json({
      listings: enriched,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: count,
        pages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error('Get admin listings error:', err);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
};

const updateAdminListingStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    const allowedStatuses = ['draft', 'pending', 'active', 'rejected', 'sold', 'archived'];
    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select('id, title, status, seller_id, slug')
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const note = typeof reason === 'string' ? reason.trim() : '';
    if (status === 'rejected' && !note) {
      return res.status(400).json({ error: 'A reason is required so the seller knows what to fix' });
    }

    const updates = { status };
    if (status === 'active') {
      updates.published_at = new Date().toISOString();
      updates.moderation_note = null;
    }
    if (status === 'rejected') {
      updates.moderation_note = note;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('listings')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    await logListingAudit(req.user.id, `${status}_listing`, id, {
      title: existing.title,
      previous_status: existing.status,
      reason: reason || null,
    });

    // Tell the seller the outcome of a review
    if (existing.status === 'pending' && ['active', 'rejected'].includes(status)) {
      await createNotification({
        userId: existing.seller_id,
        type: 'system',
        title: status === 'active' ? 'Listing approved' : 'Listing needs changes',
        body: status === 'active'
          ? `"${existing.title}" is now live in the marketplace.`
          : `"${existing.title}" was not approved: ${note}. Edit it and submit again.`,
        data: { link: status === 'active' ? `/marketplace/${existing.slug}` : '/dashboard/listings' },
      });
    }

    const verb = { archived: 'archived', active: 'approved', rejected: 'rejected' }[status] || 'updated';
    res.json({
      message: `Listing ${verb} successfully`,
      listing: updated,
    });
  } catch (err) {
    console.error('Update listing status error:', err);
    res.status(500).json({ error: 'Failed to update listing status' });
  }
};

const updateAdminListingFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const { featured } = req.body;

    if (typeof featured !== 'boolean') {
      return res.status(400).json({ error: 'featured must be a boolean' });
    }

    const { data: existing } = await supabaseAdmin
      .from('listings')
      .select('id, title, is_featured, status')
      .eq('id', id)
      .single();

    if (!existing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const { data: updated, error } = await supabaseAdmin
      .from('listings')
      .update({ is_featured: featured })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    await logListingAudit(req.user.id, featured ? 'feature_listing' : 'unfeature_listing', id, {
      title: existing.title,
      previous_value: existing.is_featured,
    });

    res.json({
      message: featured ? 'Listing featured successfully' : 'Listing removed from featured',
      listing: updated,
    });
  } catch (err) {
    console.error('Update listing feature error:', err);
    res.status(500).json({ error: 'Failed to update featured status' });
  }
};

module.exports = {
  getCategories,
  getCategoryBySlug,
  getListings,
  getRecommendedListings,
  getListingBySlug,
  getListingById,
  createListing,
  updateListing,
  deleteListing,
  publishListing,
  getMyListings,
  getAdminListings,
  updateAdminListingStatus,
  updateAdminListingFeature,
  uploadListingImage,
  deleteListingImage,
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
  getCartCount,
};
