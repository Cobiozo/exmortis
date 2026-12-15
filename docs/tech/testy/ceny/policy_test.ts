import assert from "node:assert/strict";
import { evidenceAt, discountEvidence, offerReference } from "../../../../supabase/functions/_shared/priceEvidence.ts";
import { productQuote, unitPrice } from "../../../../supabase/functions/_shared/productPrice.ts";
import { isGiftTender, isIndividualDiscount, polishMidnight, readPricePlan } from "../../../../supabase/functions/_shared/pricePolicy.ts";
import { isReduction, lowestPrice30, unitPrice as displayed, visibleCartPriceReference } from "../../../../src/lib/productPrice.js";

const regular = { id: "p", price: 29, price_regular: 29, status: "dostępny", product_type: "pdf" };
const reduce = { kind: "reduction", from: "2026-12-15", through: "2026-12-20", cents: 1900, after_cents: 2900 };
const at = (date: string) => productQuote({ ...regular, price_policy: reduce }, date);
const config = { regular_cents: 2900, active: true, is_free: false, status: "dostępny" };
const events = [
  { product_id: "p", observed_at: "2026-11-01T10:00:00Z", event_kind: "created", configuration: config },
  { product_id: "p", observed_at: "2026-12-02T10:00:00Z", event_kind: "changed", configuration: { ...config, regular_cents: 2500 } },
  { product_id: "p", observed_at: "2026-12-03T10:00:00Z", event_kind: "changed", configuration: config },
];

Deno.test("regularna, czasowa, bez końca i po zakończeniu", () => {
  assert.equal(productQuote(regular, "2026-12-15").cents, 2900);
  assert.equal(at("2026-12-14").cents, 2900);
  assert.equal(at("2026-12-15").phase, "reduction");
  assert.equal(at("2026-12-20").cents, 1900);
  assert.equal(at("2026-12-21").cents, 2900);
  const open = { ...regular, price_policy: { ...reduce, through: null, after_cents: null } };
  assert.equal(unitPrice(open, "2027-01-15"), 19);
  assert.equal(productQuote(open, "2027-01-15").ends_on, null);
  const cart = { price: 19, omnibus_reference: { end: null, price: 25, period: "30_days" } };
  assert.equal(visibleCartPriceReference(cart)?.price, 25);
});
Deno.test("premiera i zaplanowana podwyżka, anulowanie, data i grosze", () => {
  const launch = { ...regular, price_policy: { ...reduce, kind: "launch" } };
  assert.equal(productQuote(launch, "2026-12-15").phase, "launch");
  assert.deepEqual(productQuote(launch, "2026-12-16").next, { od: "2026-12-21", cena: 29 });
  const increase = { ...regular, price_policy: { kind: "increase", from: "2027-01-01", through: null, after_cents: null, cents: 3100 } };
  assert.equal(unitPrice(increase,"2026-12-31"), 29);
  assert.equal(unitPrice(increase,"2027-01-01"), 31);
  assert.equal(productQuote({...increase,price_policy:null},"2026-12-31").next,null);
  assert.equal(readPricePlan({...reduce, cents:19.1}),null);
  assert.equal(readPricePlan({...reduce, from:"2026-02-31"}),null);
  assert.equal(readPricePlan({...reduce, through:"2026-12-14"}),null);
  assert.equal(new Date(polishMidnight("2027-01-01")).toISOString(),"2026-12-31T23:00:00.000Z");
  assert.equal(new Date(polishMidnight("2027-03-28")).toISOString(),"2027-03-27T23:00:00.000Z");
  assert.equal(new Date(polishMidnight("2027-03-29")).toISOString(),"2027-03-28T22:00:00.000Z");
  assert.equal(new Date(polishMidnight("2027-10-31")).toISOString(),"2027-10-30T22:00:00.000Z");
});
Deno.test("najniższa cena obejmuje zmianę w środku dnia i kolejną obniżkę", () => {
  assert.deepEqual(evidenceAt(regular,"2026-12-15",events,[]),{price:25,period:"30_days"});
  const newer = [...events, { ...events[1], observed_at:"2026-12-15T00:00:00Z", configuration:{...config,regular_cents:1900} }];
  assert.equal(evidenceAt(regular,"2026-12-18",newer,[])?.price,19);
  const data = { available:true,codes:[],events:new Map([["p",newer]]) };
  assert.equal(offerReference({ ...regular, price_policy:reduce, price_quote:at("2026-12-18") },[],data,"2026-12-18")?.price,25);
});
Deno.test("produkt świeży i brak ciągłości; nie ma fałszywej ceny referencyjnej", () => {
  const short = [{ ...events[0], observed_at:"2026-12-12T10:00:00Z" }];
  assert.deepEqual(evidenceAt(regular,"2026-12-15",short,[]),{price:29,period:"since_launch"});
  assert.equal(evidenceAt(regular,"2026-12-15",[{ ...short[0], event_kind:"observed" }],[]),null);
  assert.equal(lowestPrice30({ ...regular, omnibus_price: 29 }),null);
  assert.equal(isReduction({ ...regular, price_quote: at("2026-12-16") }),false);
  assert.equal(displayed({ ...regular, price_quote: at("2026-12-16") }),19);
});
Deno.test("publiczny kod wymaga odniesienia; kod imienny i karta mają inną kwalifikację", () => {
  const publicCode = { discount_id:"public", observed_at:"2026-12-10T00:00:00Z", ends_at:null, event_kind:"created", offer:{active:true,products:["p"]} };
  const ctx = { available:true,codes:[publicCode],events:new Map([["p",events]]) };
  assert.equal(evidenceAt(regular,"2026-12-15",events,[publicCode]),null);
  assert.deepEqual(discountEvidence(regular,{id:"public"},ctx),{price:25,period:"30_days"});
  assert.equal(discountEvidence(regular,{id:"public"},{...ctx,codes:[{...publicCode,event_kind:"observed"}]}),null);
  assert.equal(isIndividualDiscount({tylko_konto:true}),false);
  assert.equal(isIndividualDiscount({email:"only@example.invalid"}),true);
  assert.equal(isGiftTender({opis:"Karta podarunkowa testowa"}),true);
});
