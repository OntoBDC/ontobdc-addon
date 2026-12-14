# OntoBDC dDock add-ons

Add-ons for [OntoBDC dDock](https://github.com/EliasMPJunior/ontobdc-ddock), the browser workspace for OntoBDC containers. dDock is the host. Each directory here is one add-on (`scope: addon` in `system.obdc`) and is composed into an application such as [databim.tech](https://github.com/EliasMPJunior/databim.tech) (InfoBIM, [infobim.org](https://infobim.org)).

## Add-ons

| Add-on | npm package | What it adds |
| --- | --- | --- |
| `org.ontobdc.annotation` | `@addon/org.ontobdc.annotation` | Left-menu tab **Annotations**. |
| `org.ontobdc.planner` | `@addon/org.ontobdc.planner` | Left-menu tab **Planner**, with the groups **Schedule** and **Contexts**. |
| `org.ontobdc.productivity` | `@addon/org.ontobdc.productivity` | Left-menu tab **Productivity**. |
| `org.ontobdc.social` | `@addon/org.ontobdc.social` | Left-menu tabs **Social** and **Imported conversations**, plus a WhatsApp ontology and the Python machines that import and suggest. |

UI strings for the four menu add-ons are in `ddock/plugin/i18n/locale/` for `en`, `pt-BR`, and `es-ES`.

## Annotations

The panel lists annotation types as `ontobdc annotate --list` returns them, one accordion section at a time. A check hides annotations that have `completed_at`. Sort is by title. The group menu creates an annotation of that type and exports the annotations the group is showing. An item opens on double click. Its menu can delete it, and can draw geometry when the source document has a renderer and the container is writable.

Document renderers in this add-on:

- PDF (`.pdf`), every page stacked in one image (`pdfjs-dist`)
- raster images (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.bmp`)

Flat shapes on an image: `rectangle`, `circle`, `amoeba`, `cross`. Solid shapes on a document the host opens as a model in space: `box`, `cylinder`, `sphere`, `lollipop`. The toolbar sets border colour, border width (1–12 on an image), and fill.

Commands the listeners run:

```bash
ontobdc annotate --list
ontobdc annotate --guid <id> --delete
ontobdc annotate --export excel --type <annotation-type> --language <locale> [--only <id>|<id>]
ontobdc annotate --guid <id> --shape <shape> --param <name>=<value> --stroke <colour> --stroke-width <n> [--fill <colour>]
ontobdc annotate --guid <id> --move-geometry <geometry> --by <dx>,<dy>
ontobdc annotate --guid <id> --style-geometry <geometry> --stroke <colour> --stroke-width <n> --fill <colour|none>
ontobdc annotate --guid <id> --delete-geometry <geometry>
ontobdc annotate --guid <id> --restore-geometry <geometry> --wkt <text> --position <n>
ontobdc annotate --guid <id> --clear geometry
ontobdc annotate --guid <id> --view <base64-png>
```

Excel is the only export format. The workbook is downloaded as `<container>_<group>_<date>.xlsx`.

## Productivity

Accordion groups, in order: **Tasks**, **Goals**, **Milestones**, **Work Streams**, **History**.

- Tasks, milestones, and work streams come from the container's entity datasets. A task is completed when `completion_percent` is 100 or more; the check hides those.
- Goals are a tree: `ontobdc container --entity goal --tree`.
- A work stream opens into the entity-valued fields of its framework, then the entities in those fields. The framework field editor loads a missing facade with `ontobdc context --entity <type> --inspect`.
- History is the calendars of days. Its menu creates a day with today's date.

Double-click opens the entity. The group menu creates one through the generic new-entity flow.

```bash
ontobdc container --entity task --list
ontobdc container --entity milestone --list
ontobdc container --entity goal --tree
ontobdc context --entity <type> --inspect
```

## Social

**Social** lists conversations, social groups, and people. Each row opens into the entities it is related to: a group into its conversations (`has_conversation`) and people (`membership`); a person into conversations (`participates`) and groups; a conversation into its people. Sort is by title. The group menu creates an entity of that type. Double-click opens it.

**Imported conversations** lists WhatsApp conversation records. The import creates them; the panel has no create action.

The ontology is `org.ontobdc.social/ontology/individual/whatsapp.ttl`. It declares two procedures. A job takes the local name of the node and the procedure's required parameter (`ontobdc job` in [ontobdc-wip](https://github.com/EliasMPJunior/ontobdc-wip)):

```bash
ontobdc job --create org.ontobdc.social/ontology/individual/whatsapp.ttl \
  --procedure ImportWhatsAppConversations \
  --zip-file <whatsapp-export.zip>

ontobdc job --create org.ontobdc.social/ontology/individual/whatsapp.ttl \
  --procedure SuggestWhatsAppConversation \
  --conversation <global-id>
```

`--zip-file` is the path of a ZIP exported from WhatsApp. The import reads that ZIP only. It stores the conversation as a record and the messages as comments, and skips a message whose hash (second, person, text) is already saved. `--conversation` is the global id of an imported conversation. The suggest procedure's identifier is `suggest_whats_app_conversation`, the name the suggest flow looks up. `--container` on `ontobdc job` selects the container; without it the job uses the container of the current directory.

The Python machines live under `org.ontobdc.social/ontobdc/` and run inside the OntoBDC runtime. This repository does not pin Python or those imports.

## Requirements

There is no `pyproject.toml` or `requirements.txt` in this repository. The only npm dependency is in `org.ontobdc.annotation/package.json`:

```json
"pdfjs-dist": "^4.10.38"
```

The other three `package.json` files declare no dependencies. Each package is `private`, `version` `0.0.1`, `type` `module`.

## Installing

Add-ons are not installed on their own. A dDock application's `system.obdc` lists this repository's directories under `source.package`, together with dDock. The [ontobdc-view](https://github.com/EliasMPJunior/ontobdc-view) commands, reached as `ontobdc view`, compose that system in the current directory:

```bash
ontobdc view ddock --install [github-address]
ontobdc view ddock --update
```

`--install` takes an optional GitHub repository of dDock. With no address it uses the official OntoBDC dDock repository, branch `master`, otherwise `main`, and installs the system that `system.obdc` describes. `--update` downloads that dDock and its packages again, rewrites the lock, and builds the Node application again. `ontobdc-view` must be installed in the active Python environment, or checked out where the `ontobdc` CLI can find it.

An add-on reaches the host through dDock's plugin, event, and capability conventions. It declares the npm packages it needs in its own `package.json`.

## Layout

```text
<add-on>/
├── system.obdc      scope: addon
├── package.json     name (@addon/<id>), version, npm dependencies
└── ddock/           TypeScript: adapter / domain / plugin, same layout as dDock
```

`org.ontobdc.social` also has `ontobdc/` (Python that runs in the dDock runtime) and `ontology/individual/whatsapp.ttl`.

## Related repositories

| Repository | Role |
| --- | --- |
| [ontobdc-wip](https://github.com/EliasMPJunior/ontobdc-wip) | OntoBDC engine. The `annotate`, `container`, `context`, and `job` commands these add-ons call are implemented there. |
| [infobim-wip](https://github.com/EliasMPJunior/infobim-wip) | InfoBIM CLI and engine. Published as `infobim` on PyPI. Rewrites a container command to `infobim project`. |
| [ontobdc-ddock](https://github.com/EliasMPJunior/ontobdc-ddock) | Browser host these add-ons plug into. |
| [ontobdc-view](https://github.com/EliasMPJunior/ontobdc-view) | `ontobdc view ddock --install` / `--update`. |
| [databim.tech](https://github.com/EliasMPJunior/databim.tech) | InfoBIM web application (`org.infobim`) that lists these add-ons in its `system.obdc`. |
