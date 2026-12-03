import housing from "../data/housing-pension-2026-03-01.json";

/** 국민연금법 제62조. 연기 1개월에 1,000분의 6. 공단 안내는 조기 1개월 0.5% 감액. */
export const PENSION_EARLY_PER_MONTH = 0.005;
export const PENSION_DEFER_PER_MONTH = 0.006;
export const PENSION_MAX_MONTHS = 60;

/** 국민건강보험법 시행령 제44조. 2026-10-01 시행. 장기요양 비율은 공단 2026년 안내. */
export const HEALTH_RATE = 0.0719;
export const HEALTH_PROPERTY_WON_PER_SCORE = 211.5;
export const LONG_TERM_CARE_RATE = 0.009448;

/** 소득세법 제129조 제1항 제5호의3. 퇴직소득을 연금으로 받을 때. */
export const PENSIONIZED_RETIREMENT_FACTORS = [
  { maxYear: 10, factor: 0.7 },
  { maxYear: 20, factor: 0.6 },
  { maxYear: 99, factor: 0.5 },
] as const;

const BRACKETS: { upTo: number; rate: number; deduction: number }[] = [
  { upTo: 14_000_000, rate: 0.06, deduction: 0 },
  { upTo: 50_000_000, rate: 0.15, deduction: 1_260_000 },
  { upTo: 88_000_000, rate: 0.24, deduction: 5_760_000 },
  { upTo: 150_000_000, rate: 0.35, deduction: 15_440_000 },
  { upTo: 300_000_000, rate: 0.38, deduction: 19_940_000 },
  { upTo: 500_000_000, rate: 0.4, deduction: 25_940_000 },
  { upTo: 1_000_000_000, rate: 0.42, deduction: 35_940_000 },
  { upTo: Number.POSITIVE_INFINITY, rate: 0.45, deduction: 65_940_000 },
];

export function plainMoney(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const n = Math.abs(Math.round(amount));
  const man = Math.floor(n / 10_000);
  const rest = n % 10_000;
  if (man === 0) return `${sign}${rest.toLocaleString("ko-KR")}원`;
  if (rest === 0) return `${sign}${man.toLocaleString("ko-KR")}만 원`;
  return `${sign}${man.toLocaleString("ko-KR")}만 ${rest.toLocaleString("ko-KR")}원`;
}

export function serviceYearDeduction(years: number): number {
  const y = Math.max(0, Math.floor(years));
  if (y <= 5) return y * 1_000_000;
  if (y <= 10) return 5_000_000 + (y - 5) * 2_000_000;
  if (y <= 20) return 15_000_000 + (y - 10) * 2_500_000;
  return 40_000_000 + (y - 20) * 3_000_000;
}

export function convertedSalaryDeduction(converted: number): number {
  if (converted <= 8_000_000) return converted;
  if (converted <= 70_000_000) return 8_000_000 + (converted - 8_000_000) * 0.6;
  if (converted <= 100_000_000) return 45_200_000 + (converted - 70_000_000) * 0.55;
  if (converted <= 300_000_000) return 61_700_000 + (converted - 100_000_000) * 0.45;
  return 151_700_000 + (converted - 300_000_000) * 0.35;
}

export function incomeTaxOnBase(base: number): number {
  if (base <= 0) return 0;
  const row = BRACKETS.find((b) => base <= b.upTo) ?? BRACKETS[BRACKETS.length - 1];
  return Math.max(0, Math.floor(base * row.rate - row.deduction));
}

export function pensionTiming(input: {
  monthly: number;
  months: number;
  direction: "early" | "defer";
}): { factor: number; nextMonthly: number; delta: number; sentence: string } {
  const months = Math.min(PENSION_MAX_MONTHS, Math.max(0, Math.round(input.months)));
  const rate = input.direction === "early" ? PENSION_EARLY_PER_MONTH : PENSION_DEFER_PER_MONTH;
  const factor = months * rate;
  const delta = Math.round(input.monthly * factor);
  const nextMonthly =
    input.direction === "early" ? input.monthly - delta : input.monthly + delta;
  const way = input.direction === "early" ? "일찍 받으면" : "미루면";
  const tail = input.direction === "early" ? "덜 받아요" : "더 받아요";
  const sentence = `${months}개월 ${way} 월 ${plainMoney(delta)} ${tail}.`;
  return { factor, nextMonthly, delta, sentence };
}

export function severanceTax(input: { income: number; years: number }): {
  serviceDeduction: number;
  converted: number;
  convertedDeduction: number;
  taxBase: number;
  incomeTax: number;
  pensionTaxFirst10Years: number;
  sentence: string;
} {
  const years = Math.max(1, Math.floor(input.years));
  const serviceDeduction = Math.min(input.income, serviceYearDeduction(years));
  const converted = ((input.income - serviceDeduction) / years) * 12;
  const convertedDeduction = convertedSalaryDeduction(converted);
  const taxBase = Math.max(0, converted - convertedDeduction);
  const convertedTax = incomeTaxOnBase(taxBase);
  const incomeTax = Math.floor((convertedTax / 12) * years);
  const pensionTaxFirst10Years = Math.floor(incomeTax * 0.7);
  const saved = incomeTax - pensionTaxFirst10Years;
  const sentence = `일시금 소득세는 ${plainMoney(incomeTax)}이에요. 연금으로 10년 안에 받으면 ${plainMoney(saved)} 덜 내요.`;
  return {
    serviceDeduction,
    converted,
    convertedDeduction,
    taxBase,
    incomeTax,
    pensionTaxFirst10Years,
    sentence,
  };
}

export function healthPremium(input: { annualIncome: number; propertyScore: number }): {
  incomePart: number;
  propertyPart: number;
  care: number;
  total: number;
  sentence: string;
} {
  const monthlyIncome = Math.max(0, input.annualIncome) / 12;
  const incomePart = Math.round(monthlyIncome * HEALTH_RATE);
  const propertyPart = Math.round(Math.max(0, input.propertyScore) * HEALTH_PROPERTY_WON_PER_SCORE);
  const health = incomePart + propertyPart;
  const care = Math.round((health * LONG_TERM_CARE_RATE) / HEALTH_RATE);
  const total = health + care;
  const sentence =
    input.propertyScore > 0
      ? `소득과 재산 점수를 더하면 월 ${plainMoney(total)}이에요.`
      : `소득만 보면 월 ${plainMoney(total)}이에요. 재산 점수는 빠졌어요.`;
  return { incomePart, propertyPart, care, total, sentence };
}

export function housingPension(input: { age: number; priceWon: number }): {
  monthly: number | null;
  sentence: string;
  baseDate: string;
} {
  const ages = housing.ages as number[];
  const prices = housing.pricesWon as number[];
  const table = housing.monthlyWon as Record<string, number[]>;
  if (!ages.includes(input.age) || !prices.includes(input.priceWon)) {
    return {
      monthly: null,
      baseDate: housing.baseDate,
      sentence: "표에 있는 나이와 집값만 계산해요. 그 사이 값은 공사 조회를 보세요.",
    };
  }
  const monthly = table[String(input.age)][prices.indexOf(input.priceWon)];
  return {
    monthly,
    baseDate: housing.baseDate,
    sentence: `이 칸에서는 월 ${plainMoney(monthly)}이에요.`,
  };
}

/** 소득세법 제59조의3. 연금저축 600만 원, 퇴직연금 합산 900만 원. 근로소득만 있으면 총급여 5,500만 원 이하 15%, 그 밖 12%. */
export const PENSION_SAVINGS_CAP = 6_000_000;
export const PENSION_COMBINED_CAP = 9_000_000;
export const PENSION_SALARY_THRESHOLD = 55_000_000;
export const PENSION_CREDIT_RATE_LOW = 0.15;
export const PENSION_CREDIT_RATE_HIGH = 0.12;

export function pensionCredit(input: { savings: number; irp: number; salary: number }): {
  counted: number;
  savingsLeft: number;
  totalLeft: number;
  rate: number;
  credit: number;
  sentence: string;
} {
  const savings = Math.max(0, Math.floor(input.savings));
  const irp = Math.max(0, Math.floor(input.irp));
  const savingsCounted = Math.min(savings, PENSION_SAVINGS_CAP);
  const counted = Math.min(PENSION_COMBINED_CAP, savingsCounted + Math.max(0, irp));
  const savingsLeft = PENSION_SAVINGS_CAP - savingsCounted;
  const totalLeft = PENSION_COMBINED_CAP - counted;
  const rate = input.salary <= PENSION_SALARY_THRESHOLD ? PENSION_CREDIT_RATE_LOW : PENSION_CREDIT_RATE_HIGH;
  const credit = Math.floor(counted * rate);
  const rateLabel = rate === PENSION_CREDIT_RATE_LOW ? "15%" : "12%";
  const savingsNote =
    savingsLeft > 0
      ? `연금저축에는 ${plainMoney(savingsLeft)} 더 넣을 수 있어요.`
      : "연금저축 한도는 이미 찼어요.";
  const totalNote =
    totalLeft > 0 ? `합산 남은 한도는 ${plainMoney(totalLeft)}이에요.` : "합산 한도까지 찼어요.";
  const sentence = `공제 대상은 ${plainMoney(counted)}이에요. ${savingsNote} ${totalNote} 소득세 ${rateLabel}로 ${plainMoney(credit)}이에요.`;
  return { counted, savingsLeft, totalLeft, rate, credit, sentence };
}

/** 조세특례제한법 제91조의18. 2천만 원 × [1 + 지난 햇수(4년에서 멈춤)] − 누적. 총액 1억 원. */
export const ISA_ANNUAL_UNIT = 20_000_000;
export const ISA_YEAR_CAP = 4;
export const ISA_TOTAL_CAP = 100_000_000;

function isaWon(amount: number): string {
  if (amount > 0 && amount % 100_000_000 === 0) {
    const eok = amount / 100_000_000;
    return eok === 1 ? "1억 원" : `${eok}억 원`;
  }
  return plainMoney(amount);
}

export function isaContributionRoom(input: { years: number; contributed: number }): {
  years: number;
  gross: number;
  room: number;
  totalLeft: number;
  sentence: string;
} {
  const years = Math.min(ISA_YEAR_CAP, Math.max(0, Math.floor(input.years)));
  const contributed = Math.max(0, Math.floor(input.contributed));
  const gross = ISA_ANNUAL_UNIT * (1 + years);
  const totalLeft = Math.max(0, ISA_TOTAL_CAP - contributed);
  const room = Math.max(0, Math.min(gross - contributed, totalLeft));
  const sentence = `올해 더 넣을 수 있는 금액은 ${isaWon(room)}이에요. 2,000만 원에 ${1 + years}를 곱한 ${isaWon(gross)}에서 이미 넣은 돈을 뺐어요. 전체는 1억 원을 넘기지 않아요.`;
  return { years, gross, room, totalLeft, sentence };
}

/** 소득세법 제59조의3 제4항. 전환금액의 10%와 300만 원 중 적은 금액. 지방소득세는 그 공제액의 10%. */
export const ISA_TRANSFER_CAP = 3_000_000;
export const LOCAL_CREDIT_ON_INCOME_TAX = 0.1;

export function isaTransfer(input: { amount: number; salary: number }): {
  extra: number;
  rate: number;
  incomeTax: number;
  local: number;
  combined: number;
  sentence: string;
} {
  const amount = Math.max(0, Math.floor(input.amount));
  const extra = Math.min(ISA_TRANSFER_CAP, Math.floor(amount / 10));
  const rate = input.salary <= PENSION_SALARY_THRESHOLD ? PENSION_CREDIT_RATE_LOW : PENSION_CREDIT_RATE_HIGH;
  const incomeTax = Math.floor(extra * rate);
  const local = Math.floor(incomeTax * LOCAL_CREDIT_ON_INCOME_TAX);
  const combined = incomeTax + local;
  const rateLabel = rate === PENSION_CREDIT_RATE_LOW ? "15%" : "12%";
  const sentence = `추가 한도는 ${plainMoney(extra)}이에요. 소득세 ${rateLabel}는 ${plainMoney(incomeTax)}이고, 지방소득세까지 더하면 ${plainMoney(combined)}이에요.`;
  return { extra, rate, incomeTax, local, combined, sentence };
}

/** 조세특례제한법 제126조의2. 문턱(총급여 25%)은 신용카드 사용분에서 먼저 15%로 빼고, 남으면 체크·현금영수증 30%로 뺀다. */
export const CARD_THRESHOLD_PERCENT = 25;
export const CARD_CREDIT_PERCENT = 15;
export const CARD_DEBIT_PERCENT = 30;
export const CARD_TAX_PERCENTS = [6, 15, 24, 35] as const;

function wonShare(amount: number, percent: number): number {
  return Math.floor((Math.max(0, Math.floor(amount)) * percent) / 100);
}

export function cardBasicCap(salary: number, children = 0): number {
  const kids = Math.max(0, Math.floor(children));
  const over = salary > 70_000_000;
  if (over) {
    if (kids >= 2) return 3_000_000;
    if (kids === 1) return 2_750_000;
    return 2_500_000;
  }
  if (kids >= 2) return 4_000_000;
  if (kids === 1) return 3_500_000;
  return 3_000_000;
}

export function cardDeduction(input: {
  salary: number;
  credit: number;
  debit: number;
  children?: number;
  taxRatePercent?: number;
}): {
  threshold: number;
  raw: number;
  cap: number;
  deduction: number;
  tax: number;
  taxRatePercent: number;
  sentence: string;
} {
  const salary = Math.max(0, Math.floor(input.salary));
  const credit = Math.max(0, Math.floor(input.credit));
  const debit = Math.max(0, Math.floor(input.debit));
  const taxRatePercent = CARD_TAX_PERCENTS.includes(input.taxRatePercent as (typeof CARD_TAX_PERCENTS)[number])
    ? (input.taxRatePercent as number)
    : 15;
  const threshold = wonShare(salary, CARD_THRESHOLD_PERCENT);
  const creditCut =
    threshold <= credit
      ? wonShare(threshold, CARD_CREDIT_PERCENT)
      : wonShare(credit, CARD_CREDIT_PERCENT) + wonShare(threshold - credit, CARD_DEBIT_PERCENT);
  const raw = Math.max(0, wonShare(credit, CARD_CREDIT_PERCENT) + wonShare(debit, CARD_DEBIT_PERCENT) - creditCut);
  const cap = cardBasicCap(salary, input.children ?? 0);
  const deduction = Math.min(raw, cap);
  const tax = Math.round((deduction * taxRatePercent) / 100);
  const taxNote = `세율 ${taxRatePercent}%로 보면 소득세는 약 ${plainMoney(tax)} 줄어요. 지방소득세는 따로예요.`;
  let sentence: string;
  if (raw <= 0) {
    sentence = "총급여의 25%를 아직 못 넘겼어요. 공제액은 0원이에요.";
  } else if (raw > cap) {
    sentence = `공제액은 한도 ${plainMoney(deduction)}까지예요. ${taxNote}`;
  } else {
    sentence = `공제액은 ${plainMoney(deduction)}이에요. ${taxNote}`;
  }
  return { threshold, raw, cap, deduction, tax, taxRatePercent, sentence };
}

/** 이자소득 14% + 지방소득세 1.4% = 15.4%. 단리, 원 미만 절사. rateTenth 10 = 1.0%. */
export const DEPOSIT_TAX_PER_MILLE = 154;

export function depositInterest(input: { principal: number; rateTenth: number; months: number }): {
  pretax: number;
  tax: number;
  afterTax: number;
  sentence: string;
} {
  const principal = Math.max(0, Math.round(input.principal));
  const rateTenth = Math.max(0, Math.round(input.rateTenth));
  const months = Math.max(0, Math.round(input.months));
  const pretax = Math.floor((principal * rateTenth * months) / 12_000);
  const tax = Math.floor((pretax * DEPOSIT_TAX_PER_MILLE) / 1000);
  const afterTax = pretax - tax;
  const sentence = `세전 이자는 ${plainMoney(pretax)}이에요. 15.4%를 빼면 세후 이자는 ${plainMoney(afterTax)}이에요.`;
  return { pretax, tax, afterTax, sentence };
}

export function livingGap(input: {
  spend: number;
  pension: number;
  basic: number;
  personal: number;
  other: number;
}): { gap: number; sentence: string } {
  const income = input.pension + input.basic + input.personal + input.other;
  const gap = Math.round(input.spend - income);
  if (gap > 0) return { gap, sentence: `한 달에 ${plainMoney(gap)}이 모자라요.` };
  if (gap < 0) return { gap, sentence: `한 달에 ${plainMoney(Math.abs(gap))}이 남아요.` };
  return { gap: 0, sentence: "버는 돈과 쓰는 돈이 같아요." };
}

/** K-패스 기본형 비율. 천분율. 저소득 533 = 53.3%. */
export const KPASS_RATE_PER_MILLE = {
  general: 200,
  youth: 300,
  three: 500,
  low: 533,
} as const;

/** [일반형, 플러스형] 원. 3자녀는 저소득과 같은 기준액. */
export const KPASS_THRESHOLD = {
  capital: { general: [62_000, 100_000], youth: [55_000, 90_000], low: [45_000, 80_000] },
  local: { general: [55_000, 95_000], youth: [50_000, 85_000], low: [40_000, 75_000] },
  prefer: { general: [50_000, 90_000], youth: [45_000, 80_000], low: [35_000, 70_000] },
  special: { general: [45_000, 85_000], youth: [40_000, 75_000], low: [30_000, 65_000] },
} as const;

export const KPASS_MIN_RIDES = 15;

export type KpassGroup = keyof typeof KPASS_RATE_PER_MILLE;
export type KpassRegion = keyof typeof KPASS_THRESHOLD;
export type KpassCard = "normal" | "plus";

export function kpassRefund(input: {
  fare: number;
  rides: number;
  region: KpassRegion;
  group: KpassGroup;
  card: KpassCard;
}): { rateRefund: number; flatRefund: number; best: number; sentence: string } {
  const fare = Math.max(0, Math.round(input.fare));
  const rides = Math.max(0, Math.round(input.rides));
  if (rides < KPASS_MIN_RIDES) {
    return { rateRefund: 0, flatRefund: 0, best: 0, sentence: "이용이 15회 미만이라 예상 환급은 0원이에요." };
  }
  const band = input.group === "general" ? "general" : input.group === "youth" ? "youth" : "low";
  const pair = KPASS_THRESHOLD[input.region][band];
  const threshold = pair[input.card === "plus" ? 1 : 0];
  const rateRefund = Math.floor((fare * KPASS_RATE_PER_MILLE[input.group]) / 1000);
  const flatRefund = Math.max(0, fare - threshold);
  const best = Math.max(rateRefund, flatRefund);
  const sentence = `정률은 ${plainMoney(rateRefund)}이에요. 정액은 ${plainMoney(flatRefund)}이에요. 예상 환급은 더 큰 ${plainMoney(best)}이에요.`;
  return { rateRefund, flatRefund, best, sentence };
}

/** 배당소득 14% + 지방소득세 1.4% = 15.4%. yieldTenth 50 = 5.0%. */
export const MONTHLY_DIVIDEND_TAX_PER_MILLE = 154;

export function monthlyDividendPrincipal(input: { monthlyAfterTax: number; yieldTenth: number }): {
  annualAfterTax: number;
  annualBeforeTax: number;
  principal: number;
  sentence: string;
} {
  const monthly = Math.max(0, Math.round(input.monthlyAfterTax));
  const yieldTenth = Math.max(0, Math.round(input.yieldTenth));
  const annualAfterTax = monthly * 12;
  const keep = 1000 - MONTHLY_DIVIDEND_TAX_PER_MILLE;
  const annualBeforeTax = Math.round((annualAfterTax * 1000) / keep);
  if (yieldTenth <= 0) {
    return {
      annualAfterTax,
      annualBeforeTax,
      principal: 0,
      sentence: "분배율을 0보다 크게 넣어야 원금이 나와요.",
    };
  }
  const principal = Math.round((annualBeforeTax * 1000) / yieldTenth);
  const rateLabel = (yieldTenth / 10).toFixed(1);
  const sentence = `세후 연 ${plainMoney(annualAfterTax)}이에요. 15.4%를 빼기 전은 ${plainMoney(annualBeforeTax)}이에요. 분배율 ${rateLabel}%면 원금은 ${plainMoney(principal)}이에요.`;
  return { annualAfterTax, annualBeforeTax, principal, sentence };
}

/** 금리차는 0.1%포인트 단위. gapTenth 5 = 0.5%포인트. feeTenth 6 = 수수료율 0.6%. */
export function refinanceFirstYear(input: {
  balance: number;
  gapTenth: number;
  feeTenth: number;
  remainNum: number;
  remainDen: number;
}): { interest: number; fee: number; net: number; sentence: string } {
  const balance = Math.max(0, Math.round(input.balance));
  const gapTenth = Math.max(0, Math.round(input.gapTenth));
  const feeTenth = Math.max(0, Math.round(input.feeTenth));
  const remainNum = Math.max(0, Math.round(input.remainNum));
  const remainDen = Math.max(0, Math.round(input.remainDen));
  const interest = Math.floor((balance * gapTenth) / 1000);
  const fee = remainDen === 0 ? 0 : Math.floor((balance * feeTenth * remainNum) / (1000 * remainDen));
  const net = interest - fee;
  const saved = `연 이자는 ${plainMoney(interest)} 줄어요. 수수료는 ${plainMoney(fee)}이에요.`;
  const sentence =
    net > 0
      ? `${saved} 첫해 순이득은 ${plainMoney(net)}이에요.`
      : net < 0
        ? `${saved} 첫해에는 수수료가 ${plainMoney(Math.abs(net))} 더 커요.`
        : `${saved} 첫해 순이득은 0원이에요.`;
  return { interest, fee, net, sentence };
}

/** 소득세법 제47조의2. 사적연금 1,500만 원 초과 선택. 국세청 표, 제64조의4, 지방세법 제93조 제17항. */
export function pensionIncomeDeduction(total: number): number {
  const amount = Math.max(0, Math.round(total));
  let deduction: number;
  if (amount <= 3_500_000) deduction = amount;
  else if (amount <= 7_000_000) deduction = 3_500_000 + Math.floor(((amount - 3_500_000) * 40) / 100);
  else if (amount <= 14_000_000) deduction = 4_900_000 + Math.floor(((amount - 7_000_000) * 20) / 100);
  else deduction = 6_300_000 + Math.floor(((amount - 14_000_000) * 10) / 100);
  return Math.min(9_000_000, deduction);
}

export function privatePensionTaxChoice(input: { pension: number; highBracket: boolean }): {
  over: boolean;
  separateIncome: number;
  separateLocal: number;
  separateSum: number;
  comprehensive: number;
  sentence: string;
} {
  const pension = Math.max(0, Math.round(input.pension));
  const separateIncome = Math.floor((pension * 15) / 100);
  const separateLocal = Math.floor((pension * 15) / 1000);
  const separateSum = separateIncome + separateLocal;
  const incomeAmount = pension - pensionIncomeDeduction(pension);
  const comprehensive = input.highBracket
    ? Math.floor((incomeAmount * 35) / 100)
    : incomeTaxOnBase(Math.max(0, incomeAmount - 1_500_000));
  if (pension <= 15_000_000) {
    return {
      over: false,
      separateIncome,
      separateLocal,
      separateSum,
      comprehensive,
      sentence: "1,500만 원 이하예요. 이 칸의 15% 선택은 넘는 금액에 써요.",
    };
  }
  const cheaper =
    comprehensive < separateIncome
      ? "소득세만 보면 종합과세가 더 적어요."
      : comprehensive > separateIncome
        ? "소득세만 보면 분리과세가 더 적어요."
        : "소득세가 같아요.";
  const comprehensiveLabel = input.highBracket
    ? `35% 구간 소득세는 ${plainMoney(comprehensive)}이에요.`
    : `다른 소득이 없으면 종합과세 소득세는 ${plainMoney(comprehensive)}이에요.`;
  return {
    over: true,
    separateIncome,
    separateLocal,
    separateSum,
    comprehensive,
    sentence: `분리과세는 소득세 ${plainMoney(separateIncome)}, 지방소득세 ${plainMoney(separateLocal)}, 합계 ${plainMoney(separateSum)}이에요. ${comprehensiveLabel} ${cheaper}`,
  };
}

/** 소득세법 제47조의2. 공제액 한도 900만 원. 국세청·국민연금공단 표. */
export function parentsPensionIncome(input: { taxable: number }): {
  taxable: number;
  deduction: number;
  income: number;
  eligible: boolean;
  sentence: string;
} {
  const taxable = Math.max(0, Math.round(input.taxable));
  let deduction: number;
  if (taxable <= 3_500_000) deduction = taxable;
  else if (taxable <= 7_000_000) deduction = 3_500_000 + Math.round((taxable - 3_500_000) * 0.4);
  else if (taxable <= 14_000_000) deduction = 4_900_000 + Math.round((taxable - 7_000_000) * 0.2);
  else deduction = 6_300_000 + Math.round((taxable - 14_000_000) * 0.1);
  deduction = Math.min(9_000_000, deduction);
  const income = taxable - deduction;
  const eligible = income <= 1_000_000;
  const tail = eligible ? "다른 소득이 없으면 소득 요건을 채워요." : "100만 원을 넘어요.";
  const sentence = `공제는 ${plainMoney(deduction)}이에요. 소득금액은 ${plainMoney(income)}이에요. ${tail}`;
  return { taxable, deduction, income, eligible, sentence };
}

/** 기초연금법 시행규칙 제4조 제2항 연 100분의 4, 고시 제9조 금융재산 2,000만 원. 월액은 12로 나눈 뒤 원 미만은 버린다. */
export const BASIC_FINANCE_DEDUCTION = 20_000_000;
export const BASIC_PROPERTY_RATE = 0.04;

export function irpBasicIncome(input: { balance: number; monthly: number }): {
  converted: number;
  pension: number;
  added: number;
  sentence: string;
} {
  const balance = Math.max(0, Math.floor(input.balance));
  const pension = Math.max(0, Math.floor(input.monthly));
  const base = Math.max(0, balance - BASIC_FINANCE_DEDUCTION);
  const converted = Math.floor((base * BASIC_PROPERTY_RATE) / 12);
  const added = converted + pension;
  const sentence =
    pension > 0
      ? `잔액 환산은 월 ${plainMoney(converted)}이고, 연금 월액 ${plainMoney(pension)}을 더하면 월 ${plainMoney(added)}이에요. 같은 계좌를 둘 다 넣지 마세요.`
      : `잔액에서 2,000만 원을 빼고 연 4%를 12로 나누면 월 ${plainMoney(converted)}이에요.`;
  return { converted, pension, added, sentence };
}

export const formulaMeta = {
  "pension-timing": {
    baseDate: "2026-10-28",
    oneLiner: "일찍 받으면 한 달에 0.5%씩 줄고, 미루면 한 달에 0.6%씩 늘어 평생 갑니다.",
    meaning: "줄어든 금액은 한 달이 아니라 받는 날까지 계속됩니다.",
  },
  severance: {
    baseDate: "2026-10-28",
    oneLiner: "퇴직금을 1년치로 펼쳐 세율을 곱한 뒤, 다시 근속 연수로 줄입니다.",
    meaning: "연금으로 받으면 그 소득세의 70%부터 시작합니다. 운용수익 세금은 빼 두었어요.",
  },
  health: {
    baseDate: "2026-10-28",
    oneLiner: "연 소득을 12로 나눈 뒤 7.19%를 곱하고, 재산 점수가 있으면 211.5원을 곱해 더합니다.",
    meaning: "재산 점수를 모르면 소득분과 장기요양보험료만 보여 줍니다.",
  },
  housing: {
    baseDate: "2026-03-01",
    oneLiner: "공사 표에서 나이와 집값이 만나는 칸의 월지급금을 그대로 읽습니다.",
    meaning: "표에 없는 나이는 추정하지 않습니다. 집값이 12억 원을 넘어도 12억 원 칸입니다.",
  },
  "living-gap": {
    baseDate: "2026-10-28",
    oneLiner: "한 달 생활비에서 연금과 다른 소득을 뺍니다.",
    meaning: "평균 생활비는 넣지 않았어요. 우리 집 숫자를 넣어야 빈칸이 나옵니다.",
  },
  "pension-credit": {
    baseDate: "2026-11-14",
    oneLiner: "연금저축은 600만 원, 퇴직연금과 합치면 900만 원까지 세고, 총급여 5,500만 원 이하면 15%, 넘으면 12%를 곱합니다.",
    meaning: "근로소득만 있을 때의 소득세예요. 다른 소득이 있으면 종합소득 4,500만 원으로 갈리고, 지방소득세는 연말정산 결과에 따로 나옵니다.",
  },
  "card-deduction": {
    baseDate: "2026-11-16",
    oneLiner: "총급여의 25%를 넘는 금액만 공제해요. 문턱은 신용카드에서 먼저 빼고, 넘는 신용카드는 15%, 체크카드·현금영수증은 30%예요.",
    meaning: "기본 한도까지 자른 견적이에요. 세율은 그 구간에 있다고 둔 가정이고, 지방소득세는 빠졌어요. 전통시장·대중교통 40%는 이 칸에 없어요.",
  },
  deposit: {
    baseDate: "2026-11-20",
    oneLiner: "원금에 금리와 맡긴 기간을 곱해 세전 이자를 구하고, 15.4%를 빼 세후 이자를 구해요.",
    meaning: "단리예요. 복리, 우대조건, 중도해지는 빠져 있어요. 가입 전 금융회사 금액을 다시 확인하세요.",
  },
  kpass: {
    baseDate: "2026-11-21",
    oneLiner: "월 교통비와 이용 횟수로, 비율 환급과 기준액을 넘긴 금액 중 더 큰 쪽을 구해요.",
    meaning: "일반형은 한 번 요금이 3,000원 미만인 금액만 넣으세요. 플러스형은 전체예요. 시차출퇴근과 가입 첫 달 예외는 빠져 있어요.",
  },
  "isa-transfer": {
    baseDate: "2026-11-22",
    oneLiner: "옮긴 금액의 10%와 300만 원 중 작은 금액에, 총급여 5,500만 원 이하면 15%, 넘으면 12%를 곱해요.",
    meaning: "추가 한도만 계산해요. 연금저축 600만 원 한도는 빠졌어요. 근로소득만 있을 때이고, 다른 소득이 있으면 종합소득 4,500만 원으로 갈려요. 낼 세금보다 많이 빠지지는 않아요.",
  },
  "isa-limit": {
    baseDate: "2026-11-29",
    oneLiner: "2,000만 원에 1과 지난 햇수를 곱하고, 이미 넣은 돈을 빼요. 지난 햇수는 4년에서 멈추고, 전체는 1억 원이에요.",
    meaning: "재형저축이나 장기집합투자증권저축이 있으면 총 1억 원에서 그 계약금액을 빼요. 이자와 배당을 다시 넣은 돈은 한도에 없어요.",
  },
  "monthly-dividend": {
    baseDate: "2026-11-27",
    oneLiner: "세후 월액으로 1년 금액을 만들고, 15.4%를 되돌린 뒤 분배율로 나눠요.",
    meaning: "분배율은 가정이에요. 수익률이 아니고, 원금이 줄 수 있어요. 금융소득이 2,000만 원을 넘으면 15.4%로 끝나지 않아요.",
  },
  refinance: {
    baseDate: "2026-11-29",
    oneLiner: "잔액에 금리 차이를 곱한 1년 이자에서, 수수료율에 남은 기간 비율을 곱한 돈을 빼요.",
    meaning: "원금을 나눠 갚는 이자는 빠졌어요. 수수료율은 약정서 숫자로 바꾸세요. 청구액은 금융회사 화면이 기준이에요.",
  },
  "parents-pension": {
    baseDate: "2026-12-02",
    oneLiner: "과세 연금액에서 연금소득공제를 빼면 소득금액이 나와요. 100만 원 이하면 소득 요건을 채워요.",
    meaning: "넣은 금액은 공단 화면의 과세 연금액이에요. 다른 소득이 있으면 그 소득금액을 더하세요. 나이와 실제 부양은 이 칸 밖에 있어요.",
  },
  "private-pension": {
    baseDate: "2026-12-03",
    oneLiner: "1,500만 원을 넘으면 그 연금 전체에 소득세 15%와 지방소득세 1.5%를 곱해요. 종합과세는 공제 뒤 기본세율이에요.",
    meaning: "다른 소득 없음은 본인 기본공제 150만 원만 뺀 소득세예요. 35% 구간은 연금소득금액 전부가 그 세율에 있고, 1억 5,000만 원을 넘지 않을 때예요. 세액공제와 이미 뗀 세금은 없어요.",
  },
  "irp-basic": {
    baseDate: "2026-12-04",
    oneLiner: "금융재산에서 2,000만 원을 뺀 뒤 연 4%를 12로 나눠요. 매달 받는 연금은 그 금액 그대로 더해요.",
    meaning: "집, 빚, 다른 소득은 빠져 있어요. 연금저축 잔액과 통장 잔액용이에요. 연금을 받는 계좌는 월액만 넣으세요.",
  },
} as const;
