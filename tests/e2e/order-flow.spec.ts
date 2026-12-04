import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./env";
import { lastOtp, query, randomPhone } from "./db";

/** Fills the delivery form, places the order (with the SMS code a new number needs) and returns the order number. */
async function checkout(page: Page, phone: string) {
  await expect(page).toHaveURL(/\/checkout/);
  await page.locator('[name="name"]').fill("রহিম উদ্দিন");
  await page.locator('[name="phone"]').fill(phone);
  await page.locator('[name="districtId"]').selectOption({ label: "ঢাকা (Dhaka)" });
  // Dhaka needs the thana (inside the city or the suburbs cost differently)
  const thana = page.locator('[name="thanaId"]');
  await expect(thana.locator("option").nth(1)).toBeAttached();
  await thana.selectOption({ index: 1 });
  await page.locator('[name="addressLine"]').fill("বাসা ১২, রোড ৪, ধানমন্ডি");
  const place = page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন — ৳/ });
  await expect(place).toBeEnabled();
  await place.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("এসএমএস কোড").fill(await lastOtp(phone));
  await dialog.getByRole("button", { name: /যাচাই করে অর্ডার করুন/ }).click();

  await expect(page.getByRole("heading", { name: /ধন্যবাদ/ })).toBeVisible();
  const number = page.url().match(/GS-\d{6}-\d{4}/)?.[0];
  expect(number).toBeTruthy();
  return number!;
}

/** A second order from the same phone (already verified, so no SMS code this time). */
async function placeAnother(page: Page, phone: string) {
  await page.goto("/products/ghani-sorishar-tel");
  await page.getByRole("button", { name: "এখনই কিনুন" }).first().click();
  await expect(page).toHaveURL(/\/checkout/);
  await page.locator('[name="phone"]').fill(phone);
  await page.locator('[name="districtId"]').selectOption({ label: "ঢাকা (Dhaka)" });
  const thana = page.locator('[name="thanaId"]');
  await expect(thana.locator("option").nth(1)).toBeAttached();
  await thana.selectOption({ index: 1 });
  await page.locator('[name="addressLine"]').fill("বাসা ১২, রোড ৪, ধানমন্ডি");
  if (!(await page.locator('[name="name"]').inputValue())) await page.locator('[name="name"]').fill("রহিম উদ্দিন");
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন — ৳/ }).click();
  const dialog = page.getByRole("dialog");
  if (await dialog.isVisible({ timeout: 2000 }).catch(() => false)) {
    await dialog.getByLabel("এসএমএস কোড").fill(await lastOtp(phone));
    await dialog.getByRole("button", { name: /যাচাই করে অর্ডার করুন/ }).click();
  }
  await expect(page.getByRole("heading", { name: /ধন্যবাদ/ })).toBeVisible();
}

async function stockOf(sku: string) {
  const [v] = await query<{ stockOnHand: number; stockReserved: number }>(`select "stockOnHand", "stockReserved" from "Variant" where sku = $1`, [sku]);
  return v;
}

test.describe("desktop", { tag: "@desktop" }, () => {
  test("customer orders, staff confirm, courier ships, order is delivered", async ({ page }) => {
    // ── shop ──
    await page.goto("/products/kalijira-chal");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("কালিজিরা চাল");
    const [{ sku }] = await query<{ sku: string }>(
      `select v.sku from "Variant" v join "Product" p on p.id = v."productId" where p.slug = 'kalijira-chal' order by v."sortOrder", v.id limit 1`,
    );
    const before = await stockOf(sku);
    await page.getByRole("button", { name: "এখনই কিনুন" }).first().click();
    const phone = randomPhone();
    const number = await checkout(page, phone);

    const [order] = await query<{ id: number; status: string; total: number }>(`select id, status, total from "Order" where number = $1`, [number]);
    expect(order.status).toBe("PENDING");
    expect((await stockOf(sku)).stockReserved).toBe(before.stockReserved + 1);

    // the customer can track it by order number…
    await page.goto("/track");
    const box = page.getByLabel("অর্ডার নম্বর বা মোবাইল নম্বর");
    await box.fill(number.toLowerCase().replace(/-/g, " "));
    await page.getByRole("button", { name: "ট্র্যাক করুন" }).click();
    await expect(page.getByRole("heading", { name: new RegExp(number) })).toBeVisible();
    await expect(page.getByText("রহিম উদ্দিন")).toHaveCount(0); // name and street are hidden without a login
    await expect(page.getByText("বাসা ১২")).toHaveCount(0);

    // …or by mobile number, which lists every order of that number, newest first
    await placeAnother(page, phone);
    await page.goto("/track");
    await box.fill(phone);
    await page.getByRole("button", { name: "ট্র্যাক করুন" }).click();
    await expect(page.getByRole("heading", { name: /মোট ২টি অর্ডার/ })).toBeVisible();
    const rows = page.locator("details summary .font-mono");
    await expect(rows).toHaveCount(2);
    const [newest] = await query<{ number: string }>(`select number from "Order" where "customerPhone" = $1 order by "createdAt" desc limit 1`, [phone]);
    await expect(rows.first()).toHaveText(newest.number);
    await expect(rows.nth(1)).toHaveText(number);

    // ── admin ──
    await page.goto("/admin/orders");
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.locator('[name="email"]').fill(E2E.adminEmail);
    await page.locator('[name="password"]').fill(E2E.adminPassword);
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/admin\/orders/);
    await expect(page.getByText(number)).toBeVisible();

    await page.goto(`/admin/orders/${number}`);
    await page.getByRole("button", { name: "Confirm order" }).click();
    await expect(page.getByRole("button", { name: /Book courier/ })).toBeVisible();

    await page.getByRole("button", { name: /Book courier/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Book courier" }).click();
    await expect(page.getByRole("button", { name: "Delivered", exact: true })).toBeVisible();
    expect((await query<{ status: string }>(`select status from "Order" where id = $1`, [order.id]))[0].status).toBe("SHIPPED");
    const shipped = await stockOf(sku);
    expect(shipped.stockOnHand).toBe(before.stockOnHand - 1);
    expect(shipped.stockReserved).toBe(before.stockReserved);

    await page.getByRole("button", { name: "Delivered", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delivered", exact: true }).click();
    await expect.poll(async () => (await query<{ status: string }>(`select status from "Order" where id = $1`, [order.id]))[0].status).toBe("DELIVERED");

    const moves = await query<{ reason: string }>(`select reason from "StockMovement" where "orderId" = $1 order by id`, [order.id]);
    expect(moves.map((m) => m.reason)).toEqual(["ORDER_RESERVE", "ORDER_SHIP"]);
  });
});

test.describe("landing page", { tag: "@phone" }, () => {
  test("home spotlight opens a landing page and the order is placed on the same page", async ({ page }) => {
    await page.goto("/");
    const spotlight = page.getByRole("region", { name: "বিশেষ অফার" });
    await expect(spotlight.getByRole("listitem")).toHaveCount(3);
    await spotlight.getByRole("link", { name: /সরিষার তেল/ }).click();
    await expect(page).toHaveURL(/\/landing\/ghani-sorishar-tel$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("সরিষার তেল");

    // no site menu or cart: the order form is the only way forward
    await expect(page.getByRole("link", { name: /কার্ট/ })).toHaveCount(0);
    const form = page.locator("#order");
    await form.locator("label", { hasText: "২ লিটার" }).click();
    const phone = randomPhone();
    await form.locator('[name="name"]').fill("করিম মিয়া");
    await form.locator('[name="phone"]').fill(phone);
    await form.locator('[name="districtId"]').selectOption({ label: "চট্টগ্রাম (Chattogram)" });
    const thana = form.locator('[name="thanaId"]');
    if (await thana.count()) {
      await expect(thana.locator("option").nth(1)).toBeAttached();
      await thana.selectOption({ index: 1 });
    }
    await form.locator('[name="addressLine"]').fill("বাড়ি ৭, আগ্রাবাদ, চট্টগ্রাম");
    const order = form.getByRole("button", { name: /এখনই অর্ডার করুন — ৳/ });
    await expect(order).toBeVisible();
    await order.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("এসএমএস কোড").fill(await lastOtp(phone));
    await dialog.getByRole("button", { name: /যাচাই করে অর্ডার করুন/ }).click();
    await expect(page.getByRole("heading", { name: /ধন্যবাদ/ })).toBeVisible();

    const number = page.url().match(/GS-\d{6}-\d{4}/)?.[0];
    const [row] = await query<{ source: string; slug: string; label: string; quantity: number }>(
      `select o.source, l.slug, i."variantLabel" as label, i.quantity from "Order" o join "LandingPage" l on l.id = o."landingPageId" join "OrderItem" i on i."orderId" = o.id where o.number = $1`,
      [number],
    );
    expect(row).toEqual({ source: "landing", slug: "ghani-sorishar-tel", label: "২ লিটার", quantity: 1 });
  });
});

test.describe("phone", { tag: "@phone" }, () => {
  test("adds from a category page and checks out from the cart drawer", async ({ page }) => {
    await page.goto("/collections/all");
    await page.getByRole("button", { name: /কার্টে যোগ করুন/ }).first().click();
    const go = page.getByRole("link", { name: /অর্ডার করুন — ৳/ });
    await expect(go).toBeVisible();
    await go.click();
    const number = await checkout(page, randomPhone());
    const [o] = await query<{ status: string; source: string }>(`select status, source from "Order" where number = $1`, [number]);
    expect(o.status).toBe("PENDING");
  });
});
