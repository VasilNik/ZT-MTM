import { catalog, type Criterion } from "./catalog";
import { stageLabel, type AssessmentResult, type CriterionResult } from "./scoring";

const fmt = (v: number | null) => (v === null ? "–" : v.toFixed(1));
const areaLabel = (id: string) => catalog.areas.find((a) => a.id === id)?.label ?? id;
function rec(c: Criterion, level: number): string | null {
	if (level < 1 || level > 4) return null;
	return c.recommendationsByTargetLevel[String(level) as "1" | "2" | "3" | "4"] ?? null;
}

function kpi(label: string, val: string, sub: string) {
	return {
		stack: [
			{ text: label, style: "kLabel" },
			{ text: val, style: "kVal" },
			...(sub ? [{ text: sub, style: "kLabel" }] : [])
		]
	};
}

const BAR_W = 250;

function barColor(v: number | null): string {
	if (v === null) return "#c7d0dc";
	return v < 2 ? "#b45309" : "#2457d6";
}

function barRow(label: string, value: number | null, target: number) {
	const w = value === null ? 0 : (value / 4) * BAR_W;
	const tx = (target / 4) * BAR_W;
	return [
		{ text: label, fontSize: 9, margin: [0, 3, 0, 0] },
		{
			canvas: [
				{ type: "rect", x: 0, y: 1, w: BAR_W, h: 12, r: 2, color: "#eef1f5" },
				...(value !== null ? [{ type: "rect", x: 0, y: 1, w, h: 12, r: 2, color: barColor(value) }] : []),
				{ type: "line", x1: tx, y1: 0, x2: tx, y2: 14, lineWidth: 1, lineColor: "#b45309", dash: { length: 2 } }
			]
		},
		{ text: fmt(value), fontSize: 9, bold: true, alignment: "right", margin: [0, 3, 0, 0] }
	];
}

function barChart(rows: any[][]) {
	return {
		table: { widths: [150, BAR_W, 28], body: rows },
		layout: "noBorders",
		margin: [0, 0, 0, 8]
	};
}

function recBlock(p: CriterionResult, i: number, target: number) {
	const next = rec(p.criterion, (p.ist ?? 0) + 1);
	const toTarget = rec(p.criterion, target);
	const meta = [areaLabel(p.criterion.areaId), `Ist ${p.ist} - Ziel ${target}`, `Priorität ${p.priority}`];
	if (p.criterion.quickWin === "ja") meta.push("Quick Win");
	if (p.criterion.effort) meta.push(`Aufwand: ${p.criterion.effort}`);
	const stack: any[] = [
		{ text: `${i + 1}. ${p.criterion.shortTitle}`, style: "h3" },
		{ text: meta.join(" | "), style: "metaSmall" }
	];
	if (next) stack.push({ text: [{ text: "Nächster Schritt: ", bold: true }, next] });
	if (toTarget) stack.push({ text: [{ text: "Empfehlung zum Ziel: ", bold: true }, toTarget], margin: [0, 2, 0, 0] });
	if (p.criterion.barriers)
		stack.push({ text: [{ text: "Umsetzungshürden: ", bold: true }, p.criterion.barriers], fontSize: 9, color: "#666666", margin: [0, 2, 0, 0] });
	return { unbreakable: true, stack, margin: [0, 0, 0, 10] };
}

export async function downloadReport(result: AssessmentResult) {
	const pdfMakeMod: any = await import("pdfmake/build/pdfmake");
	const vfsMod: any = await import("pdfmake/build/vfs_fonts");
	const pdfMake = pdfMakeMod.default ?? pdfMakeMod;
	pdfMake.vfs =
		vfsMod.default?.pdfMake?.vfs ?? vfsMod.pdfMake?.vfs ?? vfsMod.default?.vfs ?? vfsMod.vfs;

	const today = new Date().toLocaleDateString("de-CH", { year: "numeric", month: "long", day: "numeric" });

	const docDefinition: any = {
		pageSize: "A4",
		pageMargins: [40, 40, 40, 50],
		defaultStyle: { fontSize: 10, lineHeight: 1.3 },
		content: [
			{ text: "Zero-Trust-Reifegrad – Bericht", style: "h1" },
			{
				text: `${catalog.model.abbrev} ${catalog.model.version} | Erstellt am ${today} | Ziel-Reifegrad: ${stageLabel(result.targetLevel)} (${result.targetLevel})`,
				style: "meta",
				margin: [0, 0, 0, 16]
			},

			{ text: "Zusammenfassung", style: "h2" },
			{
				columns: [
					kpi("Ist-Reifegrad gesamt", `${fmt(result.overallAverage)} / 4`, `Lücke ${result.overallGap.toFixed(1)}`),
					kpi("Abdeckung", `${Math.round(result.coverage * 100)} %`, `${result.answered}/${result.total} bewertet`),
					kpi("Kriterien mit Lücke", String(result.criteriaWithGap), ""),
					kpi("Zielerreichung", result.goalAttainment === null ? "–" : `${Math.round(result.goalAttainment * 100)} %`, "")
				],
				columnGap: 8,
				margin: [0, 0, 0, 16]
			},

			{ text: "Reifegrad je Bereich", style: "h2" },
			barChart(result.areas.map((a) => barRow(a.area.label, a.average, result.targetLevel))),
			{
				text: `Balken = Ø-Reifegrad | gestrichelte Linie = Ziel (${result.targetLevel})`,
				style: "metaSmall",
				margin: [0, 2, 0, 16]
			},

			{ text: "Sozio-technische Dimensionen", style: "h2" },
			barChart(result.socio.map((s) => barRow(s.label, s.average, result.targetLevel))),
			{ text: "", margin: [0, 0, 0, 8] },

			{ text: `Handlungsempfehlungen (${result.priorities.length})`, style: "h2" },
			...result.priorities.map((p, i) => recBlock(p, i, result.targetLevel))
		],
		styles: {
			h1: { fontSize: 20, bold: true, margin: [0, 0, 0, 4] },
			h2: { fontSize: 14, bold: true, margin: [0, 10, 0, 6] },
			h3: { fontSize: 11, bold: true, margin: [0, 0, 0, 2] },
			meta: { fontSize: 9, color: "#666666" },
			metaSmall: { fontSize: 9, color: "#666666", margin: [0, 0, 0, 4] },
			kLabel: { fontSize: 8, color: "#666666" },
			kVal: { fontSize: 14, bold: true }
		},
		footer: (current: number, total: number) => ({
			text: `Seite ${current} von ${total}`,
			alignment: "center",
			fontSize: 8,
			color: "#999999",
			margin: [0, 10, 0, 0]
		})
	};

	pdfMake.createPdf(docDefinition).download(`ZT-MTM-Bericht-${new Date().toISOString().slice(0, 10)}.pdf`);
}