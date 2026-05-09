# Sector Blurbs

Editorial copy — one paragraph per sector, ~50 words each, framing why Utah is interesting in that sector. Investor-flavored, not encyclopedic. Specific names where they help anchor the story; absent where the story is structural.

These blurbs are imported by `<sector-spotlight-block>` (the homepage editorial section) and by the `/directory/sectors/:sector` section pages. The same paragraph appears in both places — change it here, it changes everywhere.

> **All seven blurbs below are PLACEHOLDER first-pass copy.** A reasonable starting point so visual layouts can be tested with realistic content. A separate editorial-pass task replaces these with verified, human-authored copy.

## b2b-software

Utah's deepest sector — 119 active or acquired companies and most of Silicon Slopes by weight. Lucid (~$670M raised, South Jordan), Filevine, JobNimbus, Route, and Canopy Tax sit on top of a Pluralsight-and-Qualtrics operator lineage. The Lehi–South Jordan corridor concentrates most of the new generation.

## bio-medtech

A small but real cluster — 17 companies — anchored by the University of Utah, Huntsman Cancer Institute, and the medical-device pipeline around SLC and Draper. Nomi Health (Orem, ~$246M) is the headline, with Tava Health and Xenter behind it. Device count outweighs biotech; biotech raises out-pace device on capital per company.

## consumer

Utah's outdoor-and-active identity converts directly into brand: Cotopaxi (SLC), Pura, Gabb Wireless, and a Lehi-heavy DTC bench. Limit Break ($200M, Park City) leads on capital. Smaller in count than B2B-software but disproportionately visible — the sector that puts Utah on storefronts and trail systems, not just on cap tables.

## energy

The smallest active sector — nine companies — and the sparsity is the point. Torus (Salt Lake City, ~$267M Series A) and geothermal developer Zanskar (~$180M) carry serious capital, with Hypercraft and American Battery Factory behind. Specialized, capital-intensive bets concentrated around SLC and Utah County, not a thicket of me-too plays.

## fintech

The Lehi corridor — MX (~$610M raised), plus the Galileo, Divvy, and Finicity exits before it — built a payments-and-data backbone that compounds in operator talent. Atomic and Vanilla extend it into the next wave. Utah's industrial-bank charter is the structural advantage outside investors miss; it's why fintech infrastructure disproportionately ends up here.

## marketplaces

A small set — seven companies — with outsized scale per name. Lendio (~$110M), Nursa (~$103M), and Neighbor (~$74M) all sit in Lehi or adjacent, mixing SMB-finance, healthcare-staffing, and storage marketplaces. Distro's 2026 acquisition by Vensure marks a fresh exit. Easy to overlook by count; harder to overlook by GMV.

## security

Nine companies, technically dense and unusually national-security-flavored. Strider (~$102M, South Jordan) leads on capital; Blue Eye's 2025 sale to Motorola Solutions is the recent exit. Hill AFB, the broader DoD adjacency in northern Utah, and intelligence-community alumni who relocate west feed a founder pool that's harder to find on either coast.

## Maintenance

Refresh **quarterly**. Total ongoing cost ~1 hour per quarter — re-read all seven, update one or two where the data has shifted (a new flagship company, a sector that's compounded), leave the rest alone.

The seven section headings (`## b2b-software` through `## security`) are the import contract. Importers parse the H2s and pull the paragraph below each one. Don't rename them, don't reorder them, don't add a new `## ...` section without coordinating with `<sector-spotlight-block>` and the sectors page.

The seven sector identifiers come from the `startup.sector` enum in the [startup data model](/hackathon/data-models). Adding or removing a sector means updating that enum first, then this concept, then the importing components.
