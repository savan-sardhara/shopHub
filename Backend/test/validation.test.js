const request = require('supertest');
const app = require('../app');

describe('validation', () => {
  it('rejects a missing name before touching the database', async () => {
    const response = await request(app).post('/api/v1/examples').send({});
    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.message).toBe('Validation failed');
    expect(Array.isArray(response.body.error.details)).toBe(true);
    expect(response.body.error.details[0].path).toEqual(['body', 'name']);
  });

  it('rejects a non-numeric id', async () => {
    const response = await request(app).get('/api/v1/examples/not-a-number');
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(['params', 'id']);
  });

  it('rejects malformed json', async () => {
    const response = await request(app)
      .post('/api/v1/examples')
      .set('content-type', 'application/json')
      .send('{');
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Invalid JSON body');
  });
});
