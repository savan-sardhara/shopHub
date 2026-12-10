const request = require("supertest");
const app = require("../app");
const { signAccessToken } = require("../src/utils/tokens");
const {
  reviewListQuery,
  createReviewBody,
  voteBody,
  replyBody,
} = require("../src/modules/reviews/validation");
const {
  returnListQuery,
  createReturnBody,
  updateReturnStatusBody,
} = require("../src/modules/returns/validation");
const { markSeenBody } = require("../src/modules/seller-notifications/validation");
const { presentReturn } = require("../src/modules/returns/presenter");
const { presentReviewSummary } = require("../src/modules/reviews/presenter");

const accessTokenFor = (role = "customer") =>
  signAccessToken({ sub: "user-123", role, email: "user@example.com" });

describe("review validation", () => {
  it("defaults public review listing", () => {
    expect(reviewListQuery.parse({})).toEqual({
      sort: "recent",
      page: 1,
      limit: 10,
    });
  });

  it("requires a meaningful review body and a valid rating", () => {
    expect(
      createReviewBody.safeParse({ rating: 5, body: "Too short" }).success,
    ).toBe(false);
    expect(
      createReviewBody.safeParse({
        rating: 5,
        body: "A thoughtful, detailed review.",
      }).success,
    ).toBe(true);
    expect(
      createReviewBody.safeParse({
        rating: 6,
        body: "A thoughtful, detailed review.",
      }).success,
    ).toBe(false);
  });

  it("accepts only -1, 0 or 1 votes", () => {
    expect(voteBody.safeParse({ vote: "1" }).success).toBe(true);
    expect(voteBody.safeParse({ vote: "0" }).success).toBe(true);
    expect(voteBody.safeParse({ vote: "-1" }).success).toBe(true);
    expect(voteBody.safeParse({ vote: "2" }).success).toBe(false);
  });

  it("requires a reply body", () => {
    expect(replyBody.safeParse({ reply: "" }).success).toBe(false);
    expect(replyBody.safeParse({ reply: "Thanks for the note." }).success).toBe(
      true,
    );
  });
});

describe("return validation", () => {
  it("defaults return listing and accepts statuses", () => {
    expect(returnListQuery.parse({})).toEqual({ page: 1, limit: 20 });
    expect(returnListQuery.parse({ status: "requested" }).status).toBe(
      "requested",
    );
  });

  it("requires a valid order item and reason", () => {
    expect(
      createReturnBody.safeParse({ orderItemId: "bad", reason: "Damaged" })
        .success,
    ).toBe(false);
    expect(
      createReturnBody.safeParse({
        orderItemId: "01975f6c-4444-7000-8000-000000000001",
        reason: "Damaged on arrival",
      }).success,
    ).toBe(true);
  });

  it("requires a note when declining a return", () => {
    const declined = updateReturnStatusBody.safeParse({ status: "rejected" });
    expect(declined.success).toBe(false);
    expect(
      updateReturnStatusBody.safeParse({
        status: "rejected",
        note: "Outside the return window",
      }).success,
    ).toBe(true);
    expect(
      updateReturnStatusBody.safeParse({ status: "approved" }).success,
    ).toBe(true);
  });
});

describe("seller notification validation", () => {
  it("accepts only supported notification kinds", () => {
    expect(markSeenBody.safeParse({ kind: "orders" }).success).toBe(true);
    expect(markSeenBody.safeParse({ kind: "reviews" }).success).toBe(true);
    expect(markSeenBody.safeParse({ kind: "returns" }).success).toBe(true);
    expect(markSeenBody.safeParse({ kind: "payments" }).success).toBe(false);
  });
});

describe("review and return presenters", () => {
  it("maps rating summary counts", () => {
    const summary = presentReviewSummary({
      total_reviews: "2",
      average_rating: 4.5,
      five_star: "1",
      four_star: "1",
      three_star: "0",
      two_star: "0",
      one_star: "0",
    });

    expect(summary.totalReviews).toBe(2);
    expect(summary.averageRating).toBe(4.5);
    expect(summary.ratingCounts["5"]).toBe(1);
  });

  it("maps a return request for customers and sellers", () => {
    const item = presentReturn({
      id: "return-1",
      return_number: "RT-ABC",
      order_id: "order-1",
      order_number: "SH-ABC",
      order_item_id: "item-1",
      order_status: "delivered",
      order_payment_status: "paid",
      product_id: "product-1",
      product_title: "Stoneware cup",
      product_slug: "stoneware-cup",
      image_key: "products/cup.png",
      quantity: "2",
      ordered_quantity: "2",
      unit_price_paise: "50000",
      refund_amount_paise: "100000",
      reason: "Damaged on arrival",
      comment: null,
      status: "approved",
      resolution_note: "Approved",
      refund_id: null,
      customer_name: "Asha Verma",
      customer_email: "customer@example.com",
      seller_store_name: "Mitti & Loomee",
      created_at: new Date("2026-12-10T01:00:00.000Z"),
      reviewed_at: null,
      refunded_at: null,
      updated_at: new Date("2026-12-10T01:00:00.000Z"),
    });

    expect(item.returnNumber).toBe("RT-ABC");
    expect(item.refundAmountPaise).toBe(100000);
    expect(item.product.imageUrl).toContain("products/cup.png");
    expect(item.requestedAt).toBe("2026-12-10T01:00:00.000Z");
  });
});

describe("review and return routes", () => {
  it("validates review sort before touching the database", async () => {
    const response = await request(app).get(
      "/api/v1/products/titli-hand-painted-teapot/reviews?sort=popular",
    );
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(["query", "sort"]);
  });

  it("guards seller review routes", async () => {
    const anonymous = await request(app).get("/api/v1/seller/reviews");
    expect(anonymous.status).toBe(401);

    const customer = await request(app)
      .get("/api/v1/seller/reviews")
      .set("authorization", `Bearer ${accessTokenFor("customer")}`);
    expect(customer.status).toBe(403);
  });

  it("guards admin moderation routes", async () => {
    const response = await request(app)
      .get("/api/v1/admin/reviews")
      .set("authorization", `Bearer ${accessTokenFor("customer")}`);
    expect(response.status).toBe(403);
  });

  it("requires authentication for return creation", async () => {
    const response = await request(app)
      .post("/api/v1/orders/01975f6c-4444-7000-8000-000000000001/returns")
      .send({});
    expect(response.status).toBe(401);
  });

  it("validates seller return status actions", async () => {
    const response = await request(app)
      .patch(
        "/api/v1/seller/returns/01975f6c-4444-7000-8000-000000000001/status",
      )
      .set("authorization", `Bearer ${accessTokenFor("seller")}`)
      .send({ status: "refunded" });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(["body", "status"]);
  });

  it("guards seller notification counts", async () => {
    const response = await request(app).get("/api/v1/seller/notifications");
    expect(response.status).toBe(401);
  });

  it("validates notification seen kinds before touching the database", async () => {
    const response = await request(app)
      .post("/api/v1/seller/notifications/seen")
      .set("authorization", `Bearer ${accessTokenFor("seller")}`)
      .send({ kind: "payments" });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toEqual(["body", "kind"]);
  });
});
