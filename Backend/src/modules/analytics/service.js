const model = require('./model');

const recordPageViews = async (events) => {
  await model.insertEvents(
    events.map((event) => ({
      type: 'page_view',
      visitorId: event.visitorId,
      sessionId: event.sessionId,
      path: event.path,
      referrer: event.referrer || null,
    })),
  );
};

const recordAuthEvent = async ({ type, userId }) => {
  if (!['login', 'register'].includes(type) || !userId) {
    return;
  }
  try {
    await model.insertEvents([{ type, userId }]);
  } catch (error) {
    console.error(`Failed to record ${type} analytics event`, error);
  }
};

module.exports = { recordPageViews, recordAuthEvent };
