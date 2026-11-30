"""Category metadata shared by the seed, update and build scripts.

The authoring workbook (inst/extdata/question_bank.xlsx, sheet "categories") is
the editable copy; this module provides the seed values. `update_bank.py` adds
categories that are missing from the workbook (and, with --sync-categories,
overwrites the workbook rows with the values below).
"""

GROUPS = ["Programming & Engineering", "Clinical & Regulatory", "Collaboration"]

CATEGORIES = [
    {
        "category_id": "r", "label": "R Programming", "short": "R", "group": GROUPS[0],
        "color": "#2563EB", "color2": "#7C3AED", "order": 1,
        "tagline": "The language, the tidyverse and the internals.",
        "level_1": "I can run scripts others wrote and make small edits.",
        "level_2": "I write basic scripts with dplyr/ggplot2 and fix common errors with help.",
        "level_3": "I write clean functions, joins and reshapes, and debug on my own.",
        "level_4": "I understand scoping, tidy evaluation and performance, and build packages.",
        "level_5": "I design packages and frameworks, optimise, and mentor others on R internals.",
    },
    {
        "category_id": "sas", "label": "SAS Programming", "short": "SAS", "group": GROUPS[0],
        "color": "#0F766E", "color2": "#2563EB", "order": 2,
        "tagline": "DATA steps, PROCs, macros and clean logs.",
        "level_1": "I can run existing SAS programs and find the output and the log.",
        "level_2": "I write simple DATA steps and PROCs (SORT, FREQ, MEANS) and fix obvious log errors with help.",
        "level_3": "I merge, transpose and report on my own, write basic macros and keep my logs clean.",
        "level_4": "I write robust macros, debug macro resolution and subtle log notes, and QC with PROC COMPARE.",
        "level_5": "I design validated macro libraries and SAS-to-R migrations, and mentor others on SAS internals.",
    },
    {
        "category_id": "git", "label": "Git & Version Control", "short": "Git", "group": GROUPS[0],
        "color": "#F97316", "color2": "#EF4444", "order": 3,
        "tagline": "Branches, history and recovering from mistakes.",
        "level_1": "I can clone and pull with guidance.",
        "level_2": "I commit, push and pull on a single branch.",
        "level_3": "I use feature branches and pull requests and resolve simple conflicts.",
        "level_4": "I rebase, cherry-pick and revert, and recover from mistakes with confidence.",
        "level_5": "I design branching strategies, rewrite history safely and rescue any repo.",
    },
    {
        "category_id": "shiny", "label": "Shiny", "short": "Shiny", "group": GROUPS[0],
        "color": "#0EA5E9", "color2": "#14B8A6", "order": 4,
        "tagline": "Reactivity, modules and production apps.",
        "level_1": "I can run an existing app.",
        "level_2": "I build simple single-file apps with inputs and outputs.",
        "level_3": "I use reactives, validation and modules correctly.",
        "level_4": "I build modular, tested, performant apps and debug the reactive graph.",
        "level_5": "I architect production apps: async, caching, JS interop and deployment at scale.",
    },
    {
        "category_id": "software", "label": "Software Engineering", "short": "Software", "group": GROUPS[0],
        "color": "#10B981", "color2": "#84CC16", "order": 5,
        "tagline": "Design, testing, CI and the craft of code.",
        "level_1": "I write code that runs.",
        "level_2": "I follow style guides and write basic tests.",
        "level_3": "I write testable, reviewed code with CI and pinned environments.",
        "level_4": "I design maintainable systems, refactor safely and lead code reviews.",
        "level_5": "I set engineering standards and architecture for the team.",
    },
    {
        "category_id": "tools", "label": "Internal Tools & Platform", "short": "Tools", "group": GROUPS[0],
        "color": "#A855F7", "color2": "#EC4899", "order": 6,
        "tagline": "Our platforms, pharmaverse packages and validated environments.",
        "level_1": "I know the platforms exist.",
        "level_2": "I use Workbench and the basic team tools day to day.",
        "level_3": "I publish to Connect and use the team's packages and standards on my own.",
        "level_4": "I configure deployments and environments and understand validation requirements.",
        "level_5": "I maintain and extend internal tooling and train others.",
    },
    {
        "category_id": "cdisc", "label": "CDISC Standards", "short": "CDISC", "group": GROUPS[1],
        "color": "#4F46E5", "color2": "#0EA5E9", "order": 7,
        "tagline": "CDASH, SDTM, ADaM, define.xml and conformance.",
        "level_1": "I know that SDTM and ADaM exist and roughly what they are for.",
        "level_2": "I can find my way around SDTM domains and ADSL, and follow a mapping specification.",
        "level_3": "I map SDTM domains and derive BDS and OCCDS datasets on my own, following the IGs.",
        "level_4": "I handle complex derivations (baselines, windows, time-to-event), define.xml and conformance issues.",
        "level_5": "I set the team's standards, write specifications and reviewer's guides, and defend them to regulators.",
    },
    {
        "category_id": "clinical", "label": "Clinical Trials", "short": "Trials", "group": GROUPS[1],
        "color": "#DB2777", "color2": "#F97316", "order": 8,
        "tagline": "Design, randomisation, endpoints, estimands and reporting.",
        "level_1": "I know what a randomised, blinded trial is.",
        "level_2": "I understand protocols, analysis populations and the basic trial designs.",
        "level_3": "I apply randomisation, blinding, endpoint and analysis-set rules correctly in my daily work.",
        "level_4": "I understand estimands, multiplicity, interim analyses and missing-data methods, and spot design risks.",
        "level_5": "I advise on trial design and analysis strategy, and review protocols and SAPs critically.",
    },
    {
        "category_id": "phases", "label": "Trial Phases I–IV", "short": "Phases", "group": GROUPS[1],
        "color": "#059669", "color2": "#0891B2", "order": 9,
        "tagline": "From first-in-human to post-marketing, and the milestones between.",
        "level_1": "I know that drug development runs through phases I to IV.",
        "level_2": "I can describe the goal and typical size of each phase.",
        "level_3": "I know the typical designs and endpoints of each phase and what they mean for data and reporting.",
        "level_4": "I understand dose-escalation and dose-finding designs, pivotal evidence and post-approval obligations.",
        "level_5": "I can shape a development programme and explain regulatory pathways and their trade-offs.",
    },
    {
        "category_id": "pkpd", "label": "PK/PD", "short": "PK/PD", "group": GROUPS[1],
        "color": "#7C3AED", "color2": "#DB2777", "order": 10,
        "tagline": "Concentrations, NCA, bioequivalence, modelling and exposure-response.",
        "level_1": "I know what a concentration-time curve is.",
        "level_2": "I know the main PK parameters (Cmax, Tmax, AUC, half-life) and can read PK tables.",
        "level_3": "I program NCA parameters and PK summaries correctly, including BLQ handling and geometric statistics.",
        "level_4": "I understand clearance, volume, accumulation, bioequivalence and population PK datasets and diagnostics.",
        "level_5": "I build and critique PK/PD and exposure-response models and explain them to clinical teams.",
    },
    {
        "category_id": "ich", "label": "ICH Guidelines", "short": "ICH", "group": GROUPS[1],
        "color": "#1D4ED8", "color2": "#9333EA", "order": 11,
        "tagline": "GCP, statistical principles, safety reporting and the CTD.",
        "level_1": "I know that ICH guidelines exist and that GCP applies to trials.",
        "level_2": "I know the main guidelines (E6, E9, E3, E2A) and what each covers.",
        "level_3": "I apply GCP, safety-reporting and CSR requirements correctly in my work.",
        "level_4": "I interpret E9(R1), E6(R3), E14 and the CTD in practice and explain their impact on data and outputs.",
        "level_5": "I guide teams through ICH requirements and changes, and represent our practices in audits and inspections.",
    },
    {
        "category_id": "async", "label": "Async Collaboration", "short": "Async", "group": GROUPS[2],
        "color": "#F59E0B", "color2": "#F43F5E", "order": 12,
        "tagline": "Troubleshooting, reprex, help requests and working across time zones.",
        "level_1": "I ask for a call whenever I am stuck, and mostly rely on real-time replies.",
        "level_2": "I post questions in chat or tickets, but they often need follow-up before anyone can help.",
        "level_3": "I troubleshoot first, and write self-contained help requests with a reprex, clear PRs and handoffs.",
        "level_4": "I map errors to causes quickly, unblock others in writing and document fixes so that they stay solved.",
        "level_5": "I shape the team's async culture: help-request norms, error maps, decision records and documentation.",
    },
]

CATEGORY_IDS = [c["category_id"] for c in CATEGORIES]
CATEGORY_COLUMNS = ["category_id", "label", "short", "group", "color", "color2", "order", "tagline",
                    "level_1", "level_2", "level_3", "level_4", "level_5"]

# Items that moved to another category after the first release, with their new topic and status.
# Ids never change, so existing results stay traceable. Applied by seed_bank.py and update_bank.py.
MOVED_ITEMS = {
    "TLS-015": ("cdisc", "CDISC Foundations", "active"),
    "TLS-016": ("cdisc", "ADaM Datasets & Derivations", "active"),
    "TLS-017": ("cdisc", "SDTM Domains & Variables", "active"),
    "TLS-018": ("cdisc", "ADaM Datasets & Derivations", "active"),
    "TLS-019": ("cdisc", "Define-XML & Submission Data", "active"),
    "TLS-020": ("cdisc", "ADaM Datasets & Derivations", "active"),
    "TLS-025": ("cdisc", "Conformance & Traceability", "active"),
    "TLS-026": ("cdisc", "ADaM Datasets & Derivations", "active"),
    "TLSO-005": ("cdisc", "CDISC Foundations", "active"),
    "TLSO-006": ("cdisc", "ADaM Datasets & Derivations", "active"),
}

# Original Q-Master DB section  ->  (category_id, clean topic name)
SECTION_MAP = {
    "Data Structures (core)": ("r", "Data Structures"),
    "Data Manipulation (core)": ("r", "Data Manipulation"),
    "Data Visualization (core, clinical)": ("r", "Data Visualization"),
    "Reproducible Reports & Pipelines (core, clinical)": ("r", "Reproducible Reports & Pipelines"),
    "Functional Programming & Iteration (core → plus)": ("r", "Functional Programming & Iteration"),
    "Debugging, Errors & Logging (core)": ("r", "Debugging, Errors & Logging"),
    "Performance & Parallelism (Plus → Advanced)": ("r", "Performance & Parallelism"),
    "Data Ingestion & I/O (core, clinical)": ("r", "Data Ingestion & I/O"),
    "6. Package Development (Plus → Advanced)": ("r", "Package Development"),
    "8. Interoperability (Core, Clinical)": ("r", "Interoperability"),
    "2. Version Control with Git (Core)": ("git", "Version Control with Git"),
    "Shiny (Core)": ("shiny", "Shiny"),
    "1. Project Structure (Core, Clinical)": ("software", "Project Structure"),
    "3. Code Quality & Maintainability (Core)": ("software", "Code Quality & Maintainability"),
    "4. Testing & QC (Core, Clinical)": ("software", "Testing & QC"),
    "5. Environment Management (Core)": ("software", "Environment Management"),
    "7. Automation, Collaboration & Execution (Core)": ("software", "Automation, Collaboration & Execution"),
}

# Default IRT parameters (3PL). Items may override irt_a / irt_b in the workbook.
DIFFICULTY_B = {"Easy": -1.25, "Moderate": 0.0, "Advanced": 1.25}
TYPE_A = {"single": 1.5, "multi": 1.7, "order": 1.5, "sjt": 1.1, "open": 1.3, "scenario": 1.4}

# Nine-point difficulty rating: the tier (E/M/A) plus an optional -/+ step of 0.4 logits.
# Used for irt_b when irt_b is blank. Mirrored in R/build_bank.R (QS_RATING_B).
RATING_B = {"E-": -1.65, "E": -1.25, "E+": -0.85,
            "M-": -0.4, "M": 0.0, "M+": 0.4,
            "A-": 0.85, "A": 1.25, "A+": 1.65}
RATING_TIER = {"E": "Easy", "M": "Moderate", "A": "Advanced"}

# Problem-solving facets (tags "ps:<facet>") for items written before v2.3. New items carry their tag
# in the seed files (a "G: ps:<facet>" line). Facets: errors (reading error messages and logs),
# ambiguity (ambiguous or outdated instructions), recovery (conflicts and recovery),
# troubleshooting (systematic troubleshooting).
TAGGED_ITEMS = {
    # errors: read an error message, warning or log note and say what it means
    **{i: "ps:errors" for i in (
        "R-018", "SHY-017", "SAS-014", "SAS-016", "SAS-021", "SAS-031", "SAS-045", "SAS-047", "SAS-049",
        "ASY-037", "ASY-057", "ASY-058", "ASY-059", "ASY-060", "ASY-061", "ASY-064", "ASY-065")},
    # troubleshooting: narrow down a failure systematically
    **{i: "ps:troubleshooting" for i in (
        "R-055", "R-058", "SAS-024", "SAS-046", "SHY-020", "SHY-038", "SWE-019", "SWE-024",
        "ASY-032", "ASY-033", "ASY-034", "ASY-035", "ASY-038", "ASY-039", "ASY-040", "ASY-049", "ASY-066")},
    # ambiguity: ambiguous, conflicting or outdated instructions
    **{i: "ps:ambiguity" for i in ("ASY-015", "ASY-016")},
    # recovery: conflicts, undo and incident recovery
    **{i: "ps:recovery" for i in ("GIT-013", "GIT-016", "GIT-017", "GIT-035", "GIT-036", "SWE-043", "ASY-018")},
}
