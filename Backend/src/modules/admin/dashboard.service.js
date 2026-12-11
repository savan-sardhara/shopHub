const { getPublicUrl } = require('../../infra/storage');
const model = require('./dashboard.model');

const presentDashboard = (data, days) => {
  const gmvPaise = Number(data.orders.gmv_paise || 0);
  const paidOrders = Number(data.orders.paid_orders || 0);

  return {
    rangeDays: days,
    summary: {
      visitors: Number(data.traffic.visitors || 0),
      sessions: Number(data.traffic.sessions || 0),
      pageViews: Number(data.traffic.page_views || 0),
      logins: Number(data.traffic.logins || 0),
      signups: Number(data.traffic.signups || 0),
      orders: Number(data.orders.orders || 0),
      paidOrders,
      gmvPaise,
      aovPaise: paidOrders > 0 ? Math.round(gmvPaise / paidOrders) : 0,
      activeSellers: Number(data.sellers.active_sellers || 0),
      pendingSellers: Number(data.sellers.pending_sellers || 0),
      activeProducts: Number(data.catalog.active_products || 0),
      featuredProducts: Number(data.catalog.featured_products || 0),
      activeCategories: Number(data.catalog.active_categories || 0),
    },
    series: data.series.map((row) => ({
      date: row.date,
      visitors: Number(row.visitors || 0),
      sessions: Number(row.sessions || 0),
      pageViews: Number(row.page_views || 0),
      logins: Number(row.logins || 0),
      signups: Number(row.signups || 0),
      orders: Number(row.orders || 0),
      paidOrders: Number(row.paid_orders || 0),
      gmvPaise: Number(row.gmv_paise || 0),
    })),
    topProducts: data.topProducts.map((row) => ({
      id: row.product_id || null,
      slug: row.slug,
      title: row.title,
      imageUrl: row.image_key ? getPublicUrl(row.image_key) : null,
      units: Number(row.units || 0),
      revenuePaise: Number(row.revenue_paise || 0),
      seller: row.seller_id
        ? {
            id: row.seller_id,
            storeName: row.seller_store_name || null,
            storeSlug: row.seller_store_slug || null,
          }
        : null,
      latestOrder: row.latest_order_id
        ? { id: row.latest_order_id, orderNumber: row.latest_order_number || null }
        : null,
    })),
  };
};

const getDashboard = async (days) => {
  const data = await model.getDashboardMetrics(days);
  return presentDashboard(data, days);
};

module.exports = { getDashboard, presentDashboard };
