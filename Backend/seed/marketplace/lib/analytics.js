const { newId } = require('../../../src/utils/id');
const { bulkInsert } = require('./db');
const { addDays, addMinutes } = require('./dates');
const { createRng, randomInt, chance, weightedPick } = require('./random');
const { pageMix, referrers, seasonalMultipliers } = require('../data/analytics');
const config = require('../config');

const seedAnalytics = async ({ client, identities, now, logger }) => {
  if (!config.seedAnalytics) {
    logger.step('Skipping traffic analytics (SEED_ANALYTICS=false)');
    return { events: [] };
  }

  const rng = createRng(config.randomSeed + 404);
  const events = [];

  for (let dayOffset = 0; dayOffset < config.analyticsDays; dayOffset += 1) {
    const day = addDays(now, -dayOffset);
    const month = day.getUTCMonth();
    const weekday = day.getUTCDay();
    const weekendBoost = weekday === 0 || weekday === 6 ? 1.18 : 1;
    const multiplier = seasonalMultipliers[month % 7] || 1;
    const visitorCount = Math.max(
      6,
      Math.round(randomInt(rng, 18, 46) * multiplier * weekendBoost),
    );

    for (let visitorIndex = 0; visitorIndex < visitorCount; visitorIndex += 1) {
      const visitorId = newId();
      const sessionCount = chance(rng, 0.24) ? 2 : 1;
      for (let sessionIndex = 0; sessionIndex < sessionCount; sessionIndex += 1) {
        const sessionId = newId();
        const sessionStart = new Date(day);
        sessionStart.setUTCHours(randomInt(rng, 3, 17), randomInt(rng, 0, 59), 0, 0);
        if (sessionIndex > 0) {
          sessionStart.setUTCHours(randomInt(rng, 12, 18), randomInt(rng, 0, 59), 0, 0);
        }
        const sessionMinutes = randomInt(rng, 4, 46);
        const pageCount = randomInt(rng, 1, 5);

        for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
          const occurredAt = addMinutes(sessionStart, randomInt(rng, 0, sessionMinutes));
          if (occurredAt > now) {
            continue;
          }
          const page = weightedPick(rng, pageMix);
          events.push({
            id: newId(),
            event_type: 'page_view',
            visitor_id: visitorId,
            session_id: sessionId,
            user_id: null,
            path: page.path,
            referrer: pageIndex === 0 ? weightedPick(rng, referrers, () => 1) : null,
            occurred_at: occurredAt,
            created_at: occurredAt,
          });
        }
      }
    }
  }

  const visitors = identities.customers;
  for (const customer of visitors) {
    const registeredAt = addDays(now, -customer.joinedDaysAgo);
    if (registeredAt >= addDays(now, -config.analyticsDays) && registeredAt <= now) {
      events.push({
        id: newId(),
        event_type: 'register',
        visitor_id: newId(),
        session_id: newId(),
        user_id: customer.id,
        path: null,
        referrer: null,
        occurred_at: registeredAt,
        created_at: registeredAt,
      });
    }
    const loginAt = addDays(now, -customer.lastLoginDaysAgo);
    if (loginAt >= addDays(now, -config.analyticsDays) && loginAt <= now) {
      events.push({
        id: newId(),
        event_type: 'login',
        visitor_id: newId(),
        session_id: newId(),
        user_id: customer.id,
        path: null,
        referrer: null,
        occurred_at: loginAt,
        created_at: loginAt,
      });
    }
  }

  const adminLogin = new Date(now);
  events.push({
    id: newId(),
    event_type: 'login',
    visitor_id: newId(),
    session_id: newId(),
    user_id: identities.admin.id,
    path: null,
    referrer: null,
    occurred_at: adminLogin,
    created_at: adminLogin,
  });

  await bulkInsert(
    client,
    'analytics_events',
    [
      'id',
      'event_type',
      'visitor_id',
      'session_id',
      'user_id',
      'path',
      'referrer',
      'occurred_at',
      'created_at',
    ],
    events,
  );

  logger.step(`Created ${events.length} analytics events across ${config.analyticsDays} days`);
  return { events };
};

module.exports = { seedAnalytics };
