const { newId } = require('../../utils/id');
const { query } = require('../../config/db');

const insertEvents = async (events) => {
  if (events.length === 0) {
    return;
  }

  const params = [];
  const values = events.map((event) => {
    const id = newId();
    const base = params.length;
    params.push(
      id,
      event.type,
      event.visitorId || null,
      event.sessionId || null,
      event.userId || null,
      event.path || null,
      event.referrer || null,
    );
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`;
  });

  await query(
    `INSERT INTO analytics_events (
       id, event_type, visitor_id, session_id, user_id, path, referrer
     )
     VALUES ${values.join(', ')}`,
    params,
  );
};

module.exports = { insertEvents };
