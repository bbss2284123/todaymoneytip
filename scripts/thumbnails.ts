import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import sharp from "sharp";
import { motifFor } from "../src/thumbnails/art";
import { renderCaption, renderExplainer, renderThumb, type ThumbInput } from "../src/thumbnails/render";
import { POST_THEME } from "../src/thumbnails/theme";

const postsDir = path.join(process.cwd(), "src/content/posts");
const outDir = path.join(process.cwd(), "public/thumb");
const explainDir = path.join(process.cwd(), "public/explain");

/** Extra review copies. Unset on Cloudflare so the build never touches a machine path. */
function artifactsDir(): string | null {
  const raw = process.env.ARTIFACTS_DIR?.trim();
  if (!raw) return null;
  return path.resolve(raw);
}

const styles = ["number", "compare", "question", "checklist", "timeline"] as const;
const styleName: Record<(typeof styles)[number], string> = {
  number: "숫자",
  compare: "비교",
  question: "질문",
  checklist: "체크",
  timeline: "시간",
};

const cards: Record<string, Omit<ThumbInput, "title" | "keyword" | "category" | "style" | "width" | "height">> = {
  "pension-early-defer": {
    lines: ["1년 일찍 −6%", "미루면 +7.2%"],
    caption: "비율은 평생 갑니다",
    hero: "−6%",
    heroLabel: "1년마다",
    compare: { leftLabel: "1년 일찍", left: "−6%", rightLabel: "1년 늦게", right: "+7.2%", signed: true },
    checks: ["가입 10년 이상", "감액은 평생", "부양가족연금 제외"],
    steps: ["조기수령", "정상 개시", "1년 연기", "5년 한도"],
  },
  "severance-tax": {
    lines: ["일시금 112만", "연금은 −30%"],
    caption: "10년 안이면 세액의 70%",
    hero: "−30%",
    heroLabel: "10년 안",
    compare: { leftLabel: "일시금", left: "112만", rightLabel: "10년 연금", right: "78만4천", signed: false },
    checks: ["근속 연수 확인", "10년 안은 70%", "운용수익은 제외"],
    steps: ["퇴직할 때", "일시금", "10년 연금", "20년 이후"],
  },
  "credit-card-deduction-december": {
    caption: "넘기면 체크 30%",
  },
  "year-end-tax-preview": {
    caption: "12월 18일까지 열려요",
  },
  "kpass-modu-card": {
    caption: "수도권 일반 월 6만 2천 원",
  },
  "health-dependent": {
    lines: ["소득 2,000만", "넘으면 탈락?"],
    caption: "재산 9억 초과도 탈락",
    hero: "9억",
    heroLabel: "넘으면 탈락",
    compare: { leftLabel: "소득 한도", left: "2,000만", rightLabel: "재산 한도", right: "9억", signed: false },
    checks: ["소득 2,000만 원", "9억 넘으면 탈락", "사이는 1,000만"],
    steps: ["퇴직 전", "퇴직 당일", "90일 신고", "지역보험"],
  },
  "monthly-dividend-etf": {
    caption: "분배율 5% 가정",
  },
  "cardpoint-lookup": {
    caption: "1점은 1원",
  },
  "hidden-insurance-money": {
    lines: ["숨은 보험금 찾기", "내 몫을 조회해요"],
    caption: "2025년 말 규모",
  },
  "isa-contribution-limit": {
    caption: "못 넣은 돈은 남아요",
  },
  "isa-maturity-date": {
    caption: "만료일 전에 늘려요",
  },
  "retirement-pension-return": {
    caption: "내 계좌부터 확인해요",
  },
  "marriage-birth-gift-deduction": {
    caption: "기본공제와 따로예요",
  },
  "nps-survivor-pension": {
    caption: "가입기간별 40%부터",
  },
  "housing-subscription-deduction": {
    lines: ["청약통장 소득공제", "최대 120만 원"],
    caption: "무주택 세대주와 배우자",
  },
  "year-end-tax-parents": {
    caption: "기초연금은 빠져요",
  },
  "farmland-pension-monthly": {
    lines: ["농지연금 월지급금", "조회 화면"],
    caption: "생년월일과 농지가격",
  },
  "private-pension-15m-tax": {
    caption: "다른 소득부터 보세요",
  },
  "nps-dependent-pension": {
    caption: "연 306,630원",
  },
  "irp-basic-pension": {
    caption: "선 넘으면 탈락할 수 있어요",
  },
  "severance-pay-deadline": {
    caption: "늦으면 연 20%",
  },
  "nps-voluntary-continued": {
    caption: "60세 넘어도 더 낼 수 있어요",
  },
  "pension-savings-surrender": {
    caption: "공제 안 받은 원금은 세금 없어요",
  },
  "basic-pension-couple-reduction": {
    caption: "부부 합계 최고 559,520원",
  },
  "nps-childbirth-credit": {
    caption: "상한 50개월은 빠졌어요",
  },
  "pension-savings-start": {
    caption: "개시 뒤엔 더 못 넣어요",
  },
  "health-dependent-reregister": {
    caption: "소득이 줄면 다시 올려요",
  },
  "hidden-tax-refund": {
    caption: "수수료 없이 직접 찾아요",
  },
};

const explainers: Record<string, { title: string; rows: { left: string; right: string }[] }> = {
  "pension-early-defer": {
    title: "1년 차이, 평생 갑니다",
    rows: [
      { left: "1년 일찍", right: "6% 감소" },
      { left: "1년 미룸", right: "7.2% 증가" },
    ],
  },
  "severance-tax": {
    title: "예시. 1억 원, 20년",
    rows: [
      { left: "일시금 소득세", right: "112만 원" },
      { left: "연금 10년 안", right: "78만 4,000원" },
    ],
  },
  "health-dependent": {
    title: "피부양자 탈락, 두 기준",
    rows: [
      { left: "연 소득", right: "2,000만 원 초과면 탈락" },
      { left: "과세표준 9억 초과", right: "소득과 관계없이 탈락" },
      { left: "5억 4천만 초과, 9억 이하", right: "소득 1,000만 원 이하만" },
    ],
  },
};

async function sheet(cells: { caption: string; png: Buffer }[], cols: number, cellWidth: number): Promise<Buffer> {
  const probed = await sharp(cells[0].png).metadata();
  const cellHeight = Math.round(((probed.height ?? 630) * cellWidth) / (probed.width ?? 1200));
  const labelH = 40;
  const gap = 16;
  const width = gap + cols * (cellWidth + gap);
  const rows = Math.ceil(cells.length / cols);
  const height = gap + rows * (labelH + cellHeight + gap);
  const composites: sharp.OverlayOptions[] = [];
  for (let i = 0; i < cells.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const left = gap + col * (cellWidth + gap);
    const top = gap + row * (labelH + cellHeight + gap);
    const image = await sharp(cells[i].png).resize(cellWidth, cellHeight).png().toBuffer();
    const caption = await renderCaption(cells[i].caption, cellWidth);
    composites.push({ input: caption, left, top });
    composites.push({ input: image, left, top: top + labelH });
  }
  return sharp({ create: { width, height, channels: 3, background: "#ffffff" } }).composite(composites).png().toBuffer();
}

function writeArtifact(dir: string | null, name: string, data: Buffer) {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, name), data);
}

async function main() {
  if (!readdirSync(postsDir).length) return;
  const artifactDir = artifactsDir();
  mkdirSync(outDir, { recursive: true });
  mkdirSync(explainDir, { recursive: true });
  if (!artifactDir) console.log("ARTIFACTS_DIR is unset; skipping extra artifact copies");
  const sheetCells: { caption: string; png: Buffer }[] = [];
  const smallCells: { caption: string; png: Buffer }[] = [];
  const published: { caption: string; png: Buffer }[] = [];

  for (const file of readdirSync(postsDir).filter((name) => name.endsWith(".mdx")).sort()) {
    const id = file.replace(/\.mdx$/, "");
    const parsed = matter(readFileSync(path.join(postsDir, file), "utf8"));
    const data = parsed.data as {
      title: string;
      검색어: string;
      category: string;
      thumbStyle?: ThumbInput["style"];
      thumbTitle?: string;
      thumbNumber?: string;
      thumbImage?: string;
    };
    if (data.thumbImage) {
      // 그림 대표 이미지: image-sources/thumb/<id>/*.b64를 빌드 때 public/thumb/<id>/로 푼다.
      const srcDir = path.join(process.cwd(), "image-sources", "thumb", id);
      const dir = path.join(outDir, id);
      mkdirSync(dir, { recursive: true });
      for (const name of readdirSync(srcDir).filter((n) => n.endsWith(".b64"))) {
        writeFileSync(path.join(dir, name.replace(/\.b64$/, "")), Buffer.from(readFileSync(path.join(srcDir, name), "utf8").trim(), "base64"));
      }
      continue;
    }
    const dir = path.join(outDir, id);
    mkdirSync(dir, { recursive: true });
    const base = {
      title: data.thumbTitle || data.title,
      keyword: data.검색어,
      category: data.category,
      number: data.thumbNumber,
      motif: motifFor(id, data.category),
      theme: POST_THEME[id],
      ...cards[id],
    };
    for (const style of styles) {
      const png = await renderThumb({ ...base, style, width: 1200, height: 630 });
      writeFileSync(path.join(dir, `${style}.png`), png);
      const caption = `${data.검색어} · ${styleName[style]}`;
      sheetCells.push({ caption, png });
      if (artifactDir) smallCells.push({ caption, png: await sharp(png).resize(300).png().toBuffer() });
      if (style === (data.thumbStyle ?? "question")) {
        writeFileSync(path.join(dir, "og.png"), png);
        if (id === "year-end-tax-refund-december") {
          writeFileSync(path.join(dir, "year-end-tax-refund-december-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "nps-increase-pension") {
          writeFileSync(path.join(dir, "nps-increase-pension-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "credit-card-deduction-december") {
          writeFileSync(path.join(dir, "credit-card-deduction-december-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "year-end-tax-preview") {
          writeFileSync(path.join(dir, "year-end-tax-preview-2026-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "kpass-modu-card") {
          writeFileSync(path.join(dir, "kpass-modu-card-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "isa-maturity-pension") {
          writeFileSync(path.join(dir, "isa-maturity-pension-transfer-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "pension-savings-irp-order") {
          writeFileSync(path.join(dir, "pension-savings-irp-order-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "monthly-dividend-etf") {
          writeFileSync(path.join(dir, "monthly-dividend-etf-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "cardpoint-lookup") {
          writeFileSync(path.join(dir, "cardpoint-lookup-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "hidden-insurance-money") {
          writeFileSync(path.join(dir, "hidden-insurance-money-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "isa-contribution-limit") {
          writeFileSync(path.join(dir, "isa-contribution-limit-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "mortgage-refinance") {
          writeFileSync(path.join(dir, "mortgage-refinance-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "retirement-pension-return") {
          writeFileSync(path.join(dir, "retirement-pension-return-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "marriage-birth-gift-deduction") {
          writeFileSync(path.join(dir, "marriage-birth-gift-deduction-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "nps-survivor-pension") {
          writeFileSync(path.join(dir, "nps-survivor-pension-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "housing-subscription-deduction") {
          writeFileSync(path.join(dir, "housing-subscription-deduction-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "year-end-tax-parents") {
          writeFileSync(path.join(dir, "year-end-tax-parents-dependent-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "farmland-pension-monthly") {
          writeFileSync(path.join(dir, "farmland-pension-monthly-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "private-pension-15m-tax") {
          writeFileSync(path.join(dir, "private-pension-15m-tax-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        if (id === "nps-dependent-pension") {
          writeFileSync(path.join(dir, "nps-dependent-pension-og.webp"), await sharp(png).webp({ quality: 78 }).toBuffer());
        }
        const discover = await renderThumb({ ...base, style, width: 1200, height: 675 });
        writeFileSync(path.join(dir, "discover.png"), discover);
        writeFileSync(path.join(dir, "feed.png"), discover);
        writeFileSync(path.join(dir, "feed.webp"), await sharp(discover).webp({ quality: 78 }).toBuffer());
        published.push({ caption: data.검색어, png: discover });
        const examples = new Set(["pension-early-defer", "health-dependent", "housing-monthly", "severance-tax", "unemployment-benefit"]);
        if (examples.has(id)) {
          writeArtifact(artifactDir, `example-${id}.png`, discover);
          if (artifactDir) writeArtifact(artifactDir, `example-${id}-360.png`, await sharp(discover).resize(360).png().toBuffer());
        }
      }
    }
    const diagram = explainers[id];
    if (diagram) writeFileSync(path.join(explainDir, `${id}.png`), await renderExplainer(diagram.title, diagram.rows));
    console.log(`thumb ${id}`);
  }

  const fallback = path.join(outDir, "default");
  mkdirSync(fallback, { recursive: true });
  writeFileSync(
    path.join(fallback, "og.png"),
    await renderThumb({
      title: "퇴직 전후에 필요한 돈 정보",
      keyword: "은퇴",
      category: "prepare",
      style: "timeline",
      lines: ["퇴직 전후", "돈의 순서"],
      caption: "기한 있는 일부터",
      steps: ["퇴직 전", "퇴직 당일", "다음 달", "그 이후"],
      width: 1200,
      height: 630,
    }),
  );

  const contact = await sheet(sheetCells, 5, 680);
  writeFileSync(path.join(outDir, "contact-sheet.png"), contact);
  writeArtifact(artifactDir, "contact-sheet-styles.png", contact);
  if (published.length) {
    const postsSheet = await sheet(published, 4, 560);
    writeArtifact(artifactDir, "contact-sheet.png", postsSheet);
  }
  if (artifactDir && smallCells.length) {
    writeArtifact(artifactDir, "contact-sheet-300.png", await sheet(smallCells, 5, 300));
  }
  console.log(`contact ${sheetCells.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
