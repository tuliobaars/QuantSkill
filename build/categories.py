"""Category metadata shared by the seed and build scripts.

The authoring workbook (bank/question_bank.xlsx, sheet "categories") is the
editable copy; this module only provides the initial seed values.
"""

CATEGORIES = [
    {
        "category_id": "r", "label": "R Programming", "short": "R",
        "color": "#2563EB", "color2": "#7C3AED", "order": 1,
        "tagline": "The language, the tidyverse and the internals.",
        "level_1": "I can run scripts others wrote and make small edits.",
        "level_2": "I write basic scripts with dplyr/ggplot2 and fix common errors with help.",
        "level_3": "I write clean functions, joins and reshapes, and debug on my own.",
        "level_4": "I understand scoping, tidy evaluation and performance, and build packages.",
        "level_5": "I design packages and frameworks, optimise, and mentor others on R internals.",
    },
    {
        "category_id": "git", "label": "Git & Version Control", "short": "Git",
        "color": "#F97316", "color2": "#EF4444", "order": 2,
        "tagline": "Branches, history and recovering from mistakes.",
        "level_1": "I can clone and pull with guidance.",
        "level_2": "I commit, push and pull on a single branch.",
        "level_3": "I use feature branches and pull requests and resolve simple conflicts.",
        "level_4": "I rebase, cherry-pick and revert, and recover from mistakes with confidence.",
        "level_5": "I design branching strategies, rewrite history safely and rescue any repo.",
    },
    {
        "category_id": "shiny", "label": "Shiny", "short": "Shiny",
        "color": "#0EA5E9", "color2": "#14B8A6", "order": 3,
        "tagline": "Reactivity, modules and production apps.",
        "level_1": "I can run an existing app.",
        "level_2": "I build simple single-file apps with inputs and outputs.",
        "level_3": "I use reactives, validation and modules correctly.",
        "level_4": "I build modular, tested, performant apps and debug the reactive graph.",
        "level_5": "I architect production apps: async, caching, JS interop and deployment at scale.",
    },
    {
        "category_id": "tools", "label": "Internal Tools & Platform", "short": "Tools",
        "color": "#A855F7", "color2": "#EC4899", "order": 4,
        "tagline": "Our platforms, packages and standards.",
        "level_1": "I know the platforms exist.",
        "level_2": "I use Workbench and the basic team tools day to day.",
        "level_3": "I publish to Connect and use the team's packages and standards on my own.",
        "level_4": "I configure deployments and environments and understand validation requirements.",
        "level_5": "I maintain and extend internal tooling and train others.",
    },
    {
        "category_id": "software", "label": "Software Engineering", "short": "Software",
        "color": "#10B981", "color2": "#84CC16", "order": 5,
        "tagline": "Design, testing, CI and the craft of code.",
        "level_1": "I write code that runs.",
        "level_2": "I follow style guides and write basic tests.",
        "level_3": "I write testable, reviewed code with CI and pinned environments.",
        "level_4": "I design maintainable systems, refactor safely and lead code reviews.",
        "level_5": "I set engineering standards and architecture for the team.",
    },
    {
        "category_id": "async", "label": "Async Collaboration", "short": "Async",
        "color": "#F59E0B", "color2": "#F43F5E", "order": 6,
        "tagline": "Writing, handoffs and working across time zones.",
        "level_1": "I mostly rely on meetings and real-time replies.",
        "level_2": "I use chat and tickets, but my messages often need follow-up.",
        "level_3": "I write self-contained messages, clear PRs and handoffs.",
        "level_4": "I document decisions proactively and unblock others across time zones.",
        "level_5": "I shape the team's async culture, norms and documentation.",
    },
]

CATEGORY_IDS = [c["category_id"] for c in CATEGORIES]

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
TYPE_A = {"single": 1.5, "multi": 1.7, "order": 1.5, "sjt": 1.1, "open": 1.3}
