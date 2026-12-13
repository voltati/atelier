# Atelier

An agent skill for designing responsive static websites. Start with the actual words and materials. Compare three desktop and phone pairs, develop four detailed views, then test the working site against the chosen design.

## Install

From your project root, install in the project’s skill directory. Keep the site source in a separate folder.

```bash
git clone https://github.com/voltati/atelier.git .agents/skills/atelier
cd .agents/skills/atelier
npm ci
npm run browser
npm test
```

Use Node 22+ and Python 3. If Chromium is already installed, set `CHROME` to its executable and skip `npm run browser`. Photo utilities need `python3 -m pip install -r requirements.txt` in a virtual environment. Packaging uses `flock` on Linux or WSL. Run `npm run smoke` for a temporary full site and draft package check.

## Try it

> Use $atelier to design a small site for our oral history archive. Use the recordings and transcripts in this folder. Show me three phone and desktop pairs before you build.

> Use $atelier in draft mode to finish the selected direction in ./site. Test the transcript switcher and give me a local preview package.

The skill produces editable HTML, CSS and local assets. Its browser checks cover five viewports, keyboard and touch flows, reduced motion, accessibility and performance. A local design ledger can flag repeated choices across a collection. All such warnings are advisory. Packaging creates a local `dist/` folder. Publishing is a separate action.

Read the [workflow](SKILL.md), [commands and markup](references/tooling-contract.md) or [review rubric](references/blind-jury-rubric.md).
