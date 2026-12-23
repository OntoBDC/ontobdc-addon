# OntoBDC dDock add-ons

Add-ons for [OntoBDC dDock](https://github.com/EliasMPJunior/ontobdc-ddock), the browser workspace for OntoBDC containers. dDock is the host. Each directory here is one add-on (`scope: addon` in `system.obdc`) and is composed into an application such as [databim.tech](https://github.com/EliasMPJunior/databim.tech) (InfoBIM, [infobim.org](https://infobim.org)).

## Add-ons

| Add-on | npm package | What it adds |
| --- | --- | --- |
| `org.ontobdc.annotation` | `@addon/org.ontobdc.annotation` | Left-menu tab **Annotations**. |
| `org.ontobdc.planner` | `@addon/org.ontobdc.planner` | Left-menu tab **Planner**, with the groups **Schedule**, **Contexts** and **Availability**. |
| `org.ontobdc.productivity` | `@addon/org.ontobdc.productivity` | Left-menu tab **Productivity**. |
| `org.ontobdc.shop` | `@addon/org.ontobdc.shop` | Left-menu tab **Shop**, with the groups **Quoted**, **Bought** and **Wished**. |
| `org.ontobdc.social` | `@addon/org.ontobdc.social` | Left-menu tabs **Social** and **Imported conversations**, plus a WhatsApp ontology and the Python machines that import and suggest. |

UI strings for the five menu add-ons are in `ddock/plugin/i18n/locale/` for `en`, `pt-BR`, and `es-ES`.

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

## Planner

Accordion groups, in order: **Schedule**, **Contexts**, **Availability**. Their entities are in the `planner` ontology of `brasidatacenter`.

- Schedule lists the appointments (`appointment`) by when they start.
- Contexts (`context`) come from `ontobdc container --entity context --tree`. A context is `on_site`, `remote` or `blocked`; an on-site context names its place (`location`), which the facade requires only for `on_site`. A context also says when it holds: an occurrence from `start_date` at `start_time` to `end_date` at `end_time`, and `recurrence` (`none`, `daily`, `weekly` or `monthly`), which repeats that occurrence with no last date. A weekly context repeats on the weekday of its start date, a monthly one on its day of the month (a month without it has none). An occurrence can span days, such as 20:00 to 06:00 of the next day.
- Availability is worked out, not stored, by the capability below: the time of the contexts that are on site or remote, less the time of the blocked contexts and the appointments. The dDock asks for it, for the next 7 days, whenever the Planner becomes the view of the left pane, and again when an entity is created, saved or deleted while it is shown. The time that has already passed today is not free. The group draws it as the history does: the calendar of each month with the days that have free time highlighted, and below it the stretches of the day clicked. Clicking a day also opens a tab for it: a 00:00–24:00 timeline where each free stretch is a band coloured by its context (legend on top); stretches of different contexts that overlap are shifted sideways so each stays visible, and time that is already occupied is left blank. A failure of the capability (an entity that lacks what the calculation needs, say) is shown in the group, in place of its list.

The ⋯ of Schedule and Contexts creates an appointment or a context; Availability has no menu, because it has nothing to create.

The free time is also calculated by a capability of the addon, `org.ontobdc.planner.plugin.capability.transformation.target.free_time_calculated`, in `org.ontobdc.planner/ontobdc/`; the dDock vendors that Python (`python/addons/`) and writes it in the browser runtime, which finds it through `ONTOBDC_ADDON_PATH`. Its input `days` is required; there is no default. `ontobdc run` takes the inputs of a capability as flags, and a job does the same through the procedure `CalculateFreeTime` of `org.ontobdc.planner/ontology/individual/planner.ttl`:

```bash
ontobdc run --capability org.ontobdc.planner.plugin.capability.transformation.target.free_time_calculated \
  --container <id-or-path> --days 7

ontobdc job --create org.ontobdc.planner/ontology/individual/planner.ttl \
  --procedure CalculateFreeTime \
  --days 7
```

The result is the days that have free time, each with its slots (`start` and `end` in minutes from midnight, and the context). A job needs the addon installed in the storage (`ontobdc init --addon org.ontobdc.planner`).

```bash
ontobdc container --entity context --tree
```

## Shop

Accordion groups, in order: **Quoted**, **Bought**, **Wished**. Their entities are in the `shop` ontology of `brasidatacenter`: `quotation`, `purchase` and `wish`.

A quotation states its price, currency and seller, and may state the wish it answers. A purchase states its price, currency, seller and date, and may state the quotation it accepted. An item opens into what it is related to: a wish into its quotations, a quotation into its wish and its purchases, a purchase into its quotation. Sort is by title, double-click opens the entity, and the group menu creates one through the generic new-entity flow.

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

**Social** lists conversations, social groups, people, and URLs (`uniform_resource_locator`: a title, an address and a description). Each row opens into the entities it is related to: a group into its conversations (`has_conversation`) and people (`membership`); a person into conversations (`participates`) and groups; a conversation into its people. A URL has nothing below it. Sort is by title. The group menu creates an entity of that type. Double-click opens it.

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
├── ddock/           TypeScript: adapter / domain / plugin, same layout as dDock
└── ontology/individual/presentation.ttl
                     DockAddon, panels, menus and groups of the add-on
```

`org.ontobdc.planner` also has `ontology/individual/planner.ttl`. `org.ontobdc.social` also has `ontobdc/` (Python that runs in the dDock runtime) and `ontology/individual/whatsapp.ttl`.

## Related repositories

| Repository | Role |
| --- | --- |
| [ontobdc-wip](https://github.com/EliasMPJunior/ontobdc-wip) | OntoBDC engine. The `annotate`, `container`, `context`, and `job` commands these add-ons call are implemented there. |
| [infobim-wip](https://github.com/EliasMPJunior/infobim-wip) | InfoBIM CLI and engine. Published as `infobim` on PyPI. Rewrites a container command to `infobim project`. |
| [ontobdc-ddock](https://github.com/EliasMPJunior/ontobdc-ddock) | Browser host these add-ons plug into. |
| [ontobdc-view](https://github.com/EliasMPJunior/ontobdc-view) | `ontobdc view ddock --install` / `--update`. |
| [databim.tech](https://github.com/EliasMPJunior/databim.tech) | InfoBIM web application (`org.infobim`) that lists these add-ons in its `system.obdc`. |
