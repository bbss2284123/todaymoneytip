import assert from "node:assert/strict";
import test from "node:test";
import { cardDeduction, depositInterest, housingPension, irpBasicIncome, isaContributionRoom, isaTransfer, kpassRefund, monthlyDividendPrincipal, parentsPensionIncome, pensionCredit, pensionTiming, privatePensionTaxChoice, refinanceFirstYear, severanceTax } from "../src/lib/formulas";

test("퇴직소득 1억 원 20년 예시", () => {
  const tax = severanceTax({ income: 100_000_000, years: 20 });
  assert.equal(tax.incomeTax, 1_120_000);
  assert.equal(tax.pensionTaxFirst10Years, 784_000);
});

test("조기 12개월과 연기 12개월", () => {
  assert.equal(pensionTiming({ monthly: 1_000_000, months: 12, direction: "early" }).delta, 60_000);
  assert.equal(pensionTiming({ monthly: 1_000_000, months: 12, direction: "defer" }).delta, 72_000);
});

test("연금저축 600만 원만 넣으면 남은 합산 한도는 300만 원", () => {
  const row = pensionCredit({ savings: 6_000_000, irp: 0, salary: 50_000_000 });
  assert.equal(row.counted, 6_000_000);
  assert.equal(row.savingsLeft, 0);
  assert.equal(row.totalLeft, 3_000_000);
  assert.equal(row.rate, 0.15);
  assert.equal(row.credit, 900_000);
});

test("합산 900만 원과 총급여 초과는 12%", () => {
  const full = pensionCredit({ savings: 6_000_000, irp: 3_000_000, salary: 55_000_000 });
  assert.equal(full.counted, 9_000_000);
  assert.equal(full.credit, 1_350_000);
  const high = pensionCredit({ savings: 6_000_000, irp: 3_000_000, salary: 55_000_001 });
  assert.equal(high.rate, 0.12);
  assert.equal(high.credit, 1_080_000);
});

test("예금 1억 원, 0.4%포인트, 1년은 세후 338,400원", () => {
  const row = depositInterest({ principal: 100_000_000, rateTenth: 4, months: 12 });
  assert.equal(row.pretax, 400_000);
  assert.equal(row.tax, 61_600);
  assert.equal(row.afterTax, 338_400);
});

test("신용카드 1,500만 원과 12월 체크 100만 원", () => {
  const base = cardDeduction({ salary: 50_000_000, credit: 15_000_000, debit: 0, children: 0, taxRatePercent: 15 });
  assert.equal(base.deduction, 375_000);
  assert.equal(base.sentence.includes("37만 5,000원"), true);
  const switched = cardDeduction({
    salary: 50_000_000,
    credit: 14_000_000,
    debit: 1_000_000,
    children: 0,
    taxRatePercent: 15,
  });
  assert.equal(switched.deduction, 525_000);
  assert.equal(switched.sentence.includes("52만 5,000원"), true);
  assert.equal(switched.tax - base.tax, 22_500);
});

test("문턱 아래는 0원이고 기본 한도에서 잘림", () => {
  const under = cardDeduction({ salary: 50_000_000, credit: 10_000_000, debit: 0 });
  assert.equal(under.deduction, 0);
  const mixed = cardDeduction({ salary: 50_000_000, credit: 10_000_000, debit: 3_000_000 });
  assert.equal(mixed.deduction, 150_000);
  const capped = cardDeduction({ salary: 50_000_000, credit: 40_000_000, debit: 0, children: 0 });
  assert.equal(capped.deduction, 3_000_000);
  assert.equal(cardDeduction({ salary: 50_000_000, credit: 40_000_000, debit: 0, children: 1 }).deduction, 3_500_000);
  assert.equal(cardDeduction({ salary: 50_000_000, credit: 40_000_000, debit: 0, children: 2 }).deduction, 4_000_000);
  assert.equal(cardDeduction({ salary: 70_000_001, credit: 40_000_000, debit: 0, children: 0 }).cap, 2_500_000);
  assert.equal(cardDeduction({ salary: 80_000_000, credit: 40_000_000, debit: 0, children: 1 }).cap, 2_750_000);
});

test("모두의카드 수도권 일반 9만 원은 정액 2만 8천 원", () => {
  const row = kpassRefund({ fare: 90_000, rides: 15, region: "capital", group: "general", card: "normal" });
  assert.equal(row.rateRefund, 18_000);
  assert.equal(row.flatRefund, 28_000);
  assert.equal(row.best, 28_000);
  const under = kpassRefund({ fare: 90_000, rides: 14, region: "capital", group: "general", card: "normal" });
  assert.equal(under.best, 0);
  const three = kpassRefund({ fare: 60_000, rides: 15, region: "capital", group: "three", card: "normal" });
  assert.equal(three.rateRefund, 30_000);
  assert.equal(three.flatRefund, 15_000);
  assert.equal(three.best, 30_000);
});

test("주택연금 표의 70세 3억 원", () => {
  assert.equal(housingPension({ age: 70, priceWon: 300_000_000 }).monthly, 923_000);
});

test("세후 월 50만 원, 분배율 5% 가정의 원금", () => {
  const row = monthlyDividendPrincipal({ monthlyAfterTax: 500_000, yieldTenth: 50 });
  assert.equal(row.annualAfterTax, 6_000_000);
  assert.equal(row.annualBeforeTax, 7_092_199);
  assert.equal(row.principal, 141_843_980);
  assert.equal(monthlyDividendPrincipal({ monthlyAfterTax: 500_000, yieldTenth: 40 }).principal, 177_304_975);
  assert.equal(monthlyDividendPrincipal({ monthlyAfterTax: 500_000, yieldTenth: 60 }).principal, 118_203_317);
  assert.equal(monthlyDividendPrincipal({ monthlyAfterTax: 500_000, yieldTenth: 70 }).principal, 101_317_129);
  assert.equal(monthlyDividendPrincipal({ monthlyAfterTax: 500_000, yieldTenth: 0 }).principal, 0);
});

test("ISA 납입한도는 지난 햇수와 누적을 뺀다", () => {
  const row = isaContributionRoom({ years: 1, contributed: 10_000_000 });
  assert.equal(row.years, 1);
  assert.equal(row.gross, 40_000_000);
  assert.equal(row.room, 30_000_000);
  assert.equal(isaContributionRoom({ years: 0, contributed: 0 }).room, 20_000_000);
  assert.equal(isaContributionRoom({ years: 4, contributed: 0 }).room, 100_000_000);
  assert.equal(isaContributionRoom({ years: 9, contributed: 0 }).years, 4);
  assert.equal(isaContributionRoom({ years: 9, contributed: 0 }).room, 100_000_000);
  assert.equal(isaContributionRoom({ years: 1, contributed: 50_000_000 }).room, 0);
  assert.equal(isaContributionRoom({ years: 4, contributed: 80_000_000 }).room, 20_000_000);
  assert.match(row.sentence, /3,000만 원/);
});

test("ISA 3천만 원 이전은 추가 한도 300만 원", () => {
  const low = isaTransfer({ amount: 30_000_000, salary: 50_000_000 });
  assert.equal(low.extra, 3_000_000);
  assert.equal(low.incomeTax, 450_000);
  assert.equal(low.local, 45_000);
  assert.equal(low.combined, 495_000);
  const high = isaTransfer({ amount: 30_000_000, salary: 55_000_001 });
  assert.equal(high.rate, 0.12);
  assert.equal(high.incomeTax, 360_000);
  assert.equal(high.local, 36_000);
  assert.equal(high.combined, 396_000);
  const edge = isaTransfer({ amount: 30_000_000, salary: 55_000_000 });
  assert.equal(edge.rate, 0.15);
  const small = isaTransfer({ amount: 10_000_000, salary: 40_000_000 });
  assert.equal(small.extra, 1_000_000);
  const capped = isaTransfer({ amount: 80_000_000, salary: 40_000_000 });
  assert.equal(capped.extra, 3_000_000);
});

test("주담대 3억 원, 0.5%포인트, 수수료율 예시 0.6%, 남은 1/3", () => {
  const row = refinanceFirstYear({ balance: 300_000_000, gapTenth: 5, feeTenth: 6, remainNum: 1, remainDen: 3 });
  assert.equal(row.interest, 1_500_000);
  assert.equal(row.fee, 600_000);
  assert.equal(row.net, 900_000);
  assert.match(row.sentence, /150만 원/);
  assert.match(row.sentence, /90만 원/);
  const loss = refinanceFirstYear({ balance: 100_000_000, gapTenth: 3, feeTenth: 10, remainNum: 1, remainDen: 1 });
  assert.equal(loss.interest, 300_000);
  assert.equal(loss.fee, 1_000_000);
  assert.equal(loss.net, -700_000);
  const done = refinanceFirstYear({ balance: 300_000_000, gapTenth: 5, feeTenth: 6, remainNum: 0, remainDen: 3 });
  assert.equal(done.fee, 0);
  assert.equal(done.net, 1_500_000);
});

test("부모님 국민연금 과세분 516만 6,667원은 소득금액 100만 원", () => {
  const line = parentsPensionIncome({ taxable: 5_166_667 });
  assert.equal(line.deduction, 4_166_667);
  assert.equal(line.income, 1_000_000);
  assert.equal(line.eligible, true);
  const under = parentsPensionIncome({ taxable: 5_000_000 });
  assert.equal(under.deduction, 4_100_000);
  assert.equal(under.income, 900_000);
  assert.equal(under.eligible, true);
  const four = parentsPensionIncome({ taxable: 4_000_000 });
  assert.equal(four.deduction, 3_700_000);
  assert.equal(four.income, 300_000);
  const six = parentsPensionIncome({ taxable: 6_000_000 });
  assert.equal(six.deduction, 4_500_000);
  assert.equal(six.income, 1_500_000);
  assert.equal(six.eligible, false);
  assert.equal(parentsPensionIncome({ taxable: 3_000_000 }).income, 0);
  assert.equal(parentsPensionIncome({ taxable: 7_700_000 }).deduction, 5_040_000);
  assert.equal(parentsPensionIncome({ taxable: 50_000_000 }).deduction, 9_000_000);
});

test("사적연금 1,800만 원은 다른 소득이 없으면 종합과세 소득세가 적음", () => {
  const quiet = privatePensionTaxChoice({ pension: 18_000_000, highBracket: false });
  assert.equal(quiet.over, true);
  assert.equal(quiet.separateIncome, 2_700_000);
  assert.equal(quiet.separateLocal, 270_000);
  assert.equal(quiet.separateSum, 2_970_000);
  assert.equal(quiet.comprehensive, 588_000);
  const high = privatePensionTaxChoice({ pension: 18_000_000, highBracket: true });
  assert.equal(high.comprehensive, 3_955_000);
  assert.equal(privatePensionTaxChoice({ pension: 15_000_000, highBracket: false }).over, false);
});

test("금융재산 5,000만 원은 월 10만 원, 3,000만 원은 33,333원", () => {
  const row = irpBasicIncome({ balance: 50_000_000, monthly: 0 });
  assert.equal(row.converted, 100_000);
  assert.equal(row.added, 100_000);
  assert.equal(irpBasicIncome({ balance: 30_000_000, monthly: 0 }).converted, 33_333);
  assert.equal(irpBasicIncome({ balance: 20_000_000, monthly: 0 }).converted, 0);
  assert.equal(irpBasicIncome({ balance: 50_000_000, monthly: 300_000 }).added, 400_000);
});
