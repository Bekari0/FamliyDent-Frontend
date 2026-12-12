import assert from "node:assert/strict";
import test from "node:test";
import { bookingInput, bookingServiceName, clinicDate, visitDateError } from "@familydent/contracts/applications";

test("the clinic rejects yesterday and accepts today and tomorrow across local midnight", () => {
  const before = new Date("2032-02-29T18:59:59.999Z");
  const after = new Date("2032-02-29T19:00:00.000Z");
  assert.equal(clinicDate(before), "2032-02-29");
  assert.equal(clinicDate(after), "2032-03-01");
  assert.ok(visitDateError(new Date("2032-02-28"), before));
  assert.equal(visitDateError(new Date("2032-02-29"), before), undefined);
  assert.equal(visitDateError(new Date("2032-03-01"), before), undefined);
  assert.ok(visitDateError(new Date("2032-02-29"), after));
  assert.equal(visitDateError(undefined, after), undefined);
});

test("the booking contract preserves leap days at UTC midnight and rejects impossible dates", () => {
  const booking = { name: "Fixture", phone: "+992000000020" };
  assert.equal(bookingInput.parse({ ...booking, preferredDate: "2032-02-29" }).preferredDate?.toISOString(), "2032-02-29T00:00:00.000Z");
  for (const preferredDate of ["2031-02-29", "2032-02-30", "2032-2-29"])
    assert.equal(bookingInput.safeParse({ ...booking, preferredDate }).success, false);
});

test("booking preserves the full service name within the limit and uses a published alternative above it", () => {
  const service = { title: "Я".repeat(120), shortTitle: "Терапия", slug: "therapy", id: "srv-therapy" };
  assert.equal(bookingServiceName(service), service.title);
  const long = { ...service, title: "Я".repeat(121) };
  assert.equal(bookingServiceName(long), service.shortTitle);
  assert.equal(bookingServiceName({ ...long, shortTitle: long.title }), service.slug);
  assert.equal(bookingServiceName({ ...long, shortTitle: " ", slug: "a".repeat(121) }), service.id);
  assert.equal(bookingServiceName({ ...long, shortTitle: " ", slug: "a".repeat(121), id: "b".repeat(121) }), undefined);
  assert.ok(bookingInput.safeParse({ name: "Fixture", phone: "00000", service: bookingServiceName(long) }).success);
});
