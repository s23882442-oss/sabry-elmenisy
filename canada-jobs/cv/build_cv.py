"""Build Sabry's Canadian-format CVs (Markdown + Word) from one source of truth."""
from pathlib import Path
from docx import Document
from docx.shared import Pt, RGBColor, Inches
from docx.enum.text import WD_ALIGN_PARAGRAPH

OUT = Path(__file__).parent
NAME = "SABRY HAMDY SABRY ABDALLH"
CONTACT = "Dubai, UAE · Open to relocate anywhere in Canada (incl. rural areas) · +971 54 539 9769 · sabryelmenisy@gmail.com"

LANGS = "Arabic (native) · English (intermediate, used daily at work)"
EDU = ("Bachelor of Laws (LL.B.) — Beni Suef University, Egypt · 2022",
       "Completed while working full-time.")
LICENCE = "Registered Lawyer (General Roll) — Egyptian Bar Association"

UAE_LEGAL = [
    ("Legal Assistant", "Premium Al Adheed Centre (Dubai Courts service centre), Dubai, UAE", "07/2026 – Present", [
        "Meet 15–20 clients per day, assess their legal issues and explain procedures and next steps.",
        "Register cases on the Dubai Courts system and manage each file independently from filing to judgment.",
        "Draft legal memoranda, claims and applications; submit requests to the courts.",
        "Follow up files with the Public Prosecution and court departments; track deadlines and hearings.",
    ]),
    ("Legal Assistant", "Gulf Global Al Adheed Centre (Dubai Courts service centre), Dubai, UAE", "09/2025 – 06/2026", [
        "Handled a high daily volume of clients in labour, civil and commercial matters.",
        "Registered cases, drafted memoranda and applications, and followed up court procedures.",
        "Centre closed in 06/2026; moved to a similar role at Premium Al Adheed Centre.",
    ]),
    ("Legal Trainee", "Salma Al Ketbi Advocates · Hasad Debt Collection · Jumaa Al Naqbi Advocates, Dubai, UAE", "07/2025 – 09/2025", [
        "Practical training in UAE litigation, legal research and debt collection procedures.",
    ]),
]
EG_LEGAL = ("Legal Researcher / Legal Assistant", "Law Office of Mr. Mohamed Farag, Egypt", "03/2025 – 06/2025", [
    "Researched legislation and court rulings; drafted memoranda and pleadings; supported case follow-up.",
])
MAKKAH = [
    ("Accountant", "Makkah Establishment for Electrical Supplies, Giza, Egypt", "2023 – 02/2025", [
        "Issued sales invoices and reconciled customer accounts.",
        "Recorded purchase and sales invoices, cheques, payments and payroll in Orga Soft accounting software.",
    ]),
    ("Sales Representative", "Makkah Establishment for Electrical Supplies, Giza, Egypt", "2019 – 2022", [
        "Covered a different governorate each day, serving ~10 retail shops and small distributors per region.",
        "Built long-term customer relationships, took orders and followed up collections.",
    ]),
    ("Warehouse Worker", "Makkah Establishment for Electrical Supplies, Giza, Egypt", "2018 – 2019", [
        "Received, stored, picked and loaded electrical goods; supported stock counts.",
    ]),
]
OTHER = ("Additional hands-on experience: construction labourer (residential compound site, Cairo), "
         "restaurant worker, electrical-supplies shop assistant, and family farm work in Egypt.")

VERSIONS = {
    "legal": dict(
        title="Legal Assistant / Legal Researcher / Arabic Legal Support",
        summary=("Legal assistant and Egyptian-licensed lawyer with hands-on experience in Dubai Courts service "
                 "centres, meeting 15–20 clients a day and managing cases from registration to completion. "
                 "Strong in legal drafting, case follow-up and client communication in Arabic and English, "
                 "backed by 6+ years of business experience in sales, accounting and warehouse operations."),
        skills=["Case registration & file management", "Legal memoranda, claims & applications",
                "Client intake & communication (15–20 clients/day)", "Labour, civil & commercial matters",
                "Debt collection procedures", "Arabic–English communication",
                "MS Word, Excel, court e-portals", "Invoicing & accounts reconciliation (Orga Soft)"],
        jobs=UAE_LEGAL + [EG_LEGAL] + MAKKAH,
    ),
    "general": dict(
        title="Warehouse / Sales / Accounting Clerk / General Labour",
        summary=("Hard-working, reliable worker with 7+ years of experience across warehouse operations, "
                 "field sales, accounting and client service in Egypt and the UAE. Used to physical work, "
                 "long hours and fast-paced environments; grew from warehouse worker to sales representative "
                 "to accountant in the same company. Ready to relocate anywhere in Canada, including rural areas."),
        skills=["Warehouse: receiving, picking, loading, stock counts", "Field sales & customer relationships",
                "Invoicing, payments & payroll entry (Orga Soft)", "Customer service (15–20 clients/day)",
                "Construction & farm work experience", "Arabic & English communication",
                "MS Word & Excel", "Reliable, punctual, fast learner"],
        jobs=MAKKAH + UAE_LEGAL[:2] + [EG_LEGAL],
    ),
}


def write_md(key, v):
    L = [f"# {NAME}", CONTACT, "", f"**{v['title']}**", "", "## PROFESSIONAL SUMMARY", v["summary"], "",
         "## CORE SKILLS"] + [f"- {s}" for s in v["skills"]] + ["", "## WORK EXPERIENCE"]
    for t, org, d, bullets in v["jobs"]:
        L += ["", f"**{t}** — {org} · {d}"] + [f"- {b}" for b in bullets]
    L += ["", OTHER, "", "## EDUCATION", f"**{EDU[0]}**  ", EDU[1], "", "## LICENCE", LICENCE, "",
          "## LANGUAGES", LANGS, ""]
    (OUT / f"CV-{key}.md").write_text("\n".join(L), encoding="utf-8")


def heading(doc, text):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.bold = True; r.font.size = Pt(11.5); r.font.color.rgb = RGBColor(0x1F, 0x3A, 0x5F)
    p.paragraph_format.space_before = Pt(8); p.paragraph_format.space_after = Pt(2)


def write_docx(key, v):
    doc = Document()
    for s in doc.sections:
        s.top_margin = s.bottom_margin = Inches(0.6); s.left_margin = s.right_margin = Inches(0.7)
    st = doc.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(10.5)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(NAME); r.bold = True; r.font.size = Pt(18)
    p = doc.add_paragraph(CONTACT); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run(v["title"]).italic = True
    heading(doc, "PROFESSIONAL SUMMARY"); doc.add_paragraph(v["summary"])
    heading(doc, "CORE SKILLS")
    t = doc.add_table(rows=(len(v["skills"]) + 1) // 2, cols=2)
    for i, s in enumerate(v["skills"]):
        t.cell(i // 2, i % 2).text = "• " + s
    heading(doc, "WORK EXPERIENCE")
    for title, org, d, bullets in v["jobs"]:
        p = doc.add_paragraph(); p.paragraph_format.space_before = Pt(5); p.paragraph_format.space_after = Pt(0)
        p.add_run(title).bold = True; p.add_run(f" — {org}   |   {d}")
        for b in bullets:
            bp = doc.add_paragraph(b, style="List Bullet"); bp.paragraph_format.space_after = Pt(0)
    doc.add_paragraph(OTHER).paragraph_format.space_before = Pt(5)
    heading(doc, "EDUCATION"); p = doc.add_paragraph(); p.add_run(EDU[0]).bold = True; p.add_run("\n" + EDU[1])
    heading(doc, "LICENCE"); doc.add_paragraph(LICENCE)
    heading(doc, "LANGUAGES"); doc.add_paragraph(LANGS)
    doc.save(OUT / f"CV-{key}.docx")


for k, v in VERSIONS.items():
    write_md(k, v); write_docx(k, v)
print("built:", ", ".join(VERSIONS))
