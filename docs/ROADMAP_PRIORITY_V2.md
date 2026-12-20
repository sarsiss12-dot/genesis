# GENESIS — Dependency-first roadmap V2
Planning overlay, not implementation status. Preserve all existing stable F0/F1 and GEN-* IDs and DESIGN_ADDENDUM_01–08; reconcile with actual branch ROADMAP/STATUS before next implementation. Display numbers in conversation are not replacement task IDs. F1.0 active prompt unchanged. F0 partial based on prior reports and limited Android screenshots; current branch progress not independently checked.
## Ordered packages (planning labels, map to existing IDs rather than renaming)
0 Technical foundation: deterministic ticks, saves/migrations, authoritative commands, coordinate model, meteor collisions, performance and mobile acceptance.
1 Organic worlds: fullscreen/aspect, procedural art, camera, layers, grouped buildings, persistent craters, lighting, LOD.
2 Pregame/species/world generation: system/planet editor, compatible biospheres, anatomy, solvents, traits, architecture, initial states; reserve religion/culture schema only.
3 Population/ecology: cohorts, jobs, food/solvents, health/happiness, flora/fauna, degradation, crisis, automation.
4 Economy/construction: limited real resources, extraction, energy, recipes, stocks, surface/underground construction, queues, upkeep, recycling, species buildings, diagnostics.
5 Research: modular graph, parallel research, prerequisites, discovery unlocks, alternative species paths, early space pacing. Minimal research gating may be introduced earlier.
6 Units/local transport: modular designs, land/sea/air/subsurface, logistics, fuel, grouping, quick select, terrain/gate pathing.
7 Space/exploration: observatories, per-player fog, directional HUD, ships, delta-v, launch/landing, biological/electromagnetic launchers, payloads, multi-node maneuver planner, future ephemeris/rotation, gravity assists, windows, fleet feasibility, fuel transfer, rescue/loss.
8 Colonization/interplanetary logistics: target-specific pods/ships, life support, surface/subsurface/orbit, gas harvest, asteroid mining, non-colony extraction, physical trade/transport/migration, strategic bases, autonomy foundation.
9 AI/diplomacy: integrate incremental AI from earlier packages, economy/research/space/colonies, personalities, first contact, treaties, licenses, alliances, intelligence, independence.
10 Warfare: land/sea/air/space combat, HP/armor/shields, walls/gates/forts, orbital batteries, biological defense, supply, siege/blockade, regional occupation, fatigue, peace, persistent damage, military AI.
11 Society/politics/culture/religion: governance, separate trees, cultural spread, detailed pregame religion editor, ritual progression, temples, organizations, schisms, cross-species faith, religious diplomacy/war and counterplay. Religion not early priority.
12 Advanced civilization: genetic/synthetic transformation, species creation, late optional companies and finance, terraforming, artificial layers/worlds, orbital rings/elevators, moving bodies, Dyson swarms, organic megastructures.
13 Final acceptance: real network MP, reconnect, long saves, stress, real Android, balance, tutorial, audio, UI, accessibility and bug fixes.
## Cross-cutting rules
Gameplay first, single star system, agricultural start, early space accessible. Every package tests save/load, deterministic execution, host validation/knowledge isolation, performance, Android interaction where relevant. Incremental AI and UI throughout; no late architectural rewrite. Build a playable vertical slice before expanding content catalogs: species/homeworld -> food/mining -> build -> research -> launch probe -> survey moon -> establish outpost -> resupply -> save/reload. Basic prototypes can cross package boundaries only with explicit scope and tracking. Preserve all detailed addenda including deferred tasks; this is a priority overlay, not deletion. No paid operations or main merge without approval. Update actual tracking docs next implementation package, report evidence and blockers; no unverified completion claims.

## Dal uzlaştırması (`claude/inspiring-archimedes-ote1wf`, 2026-12-20)
Bu bölüm dalın gerçek durumunu planlama paketleriyle eşler. Görev kimlikleri değişmez; durumlar STATUS ve ROADMAP'tedir.

| Paket | Dal karşılığı | Durum (STATUS'a göre) |
|---|---|---|
| 0 Teknik temel | F0-01..09; F1.0-05; F2.0-01 (dönüş yönü), F2.0-02 (KI-0020) | F0 KISMEN (gerçek cihaz kanıtı yok); F2.0-01 TAMAMLANDI; F2.0-02 KISMEN (KI-0020 açık) |
| 1 Organik dünyalar | F1.0-00..06 | KISMEN (gerçek Android kanıtı yok, KI-0020) |
| 2 Pregame/tür/dünya üretimi | F2.0-03..07 (ilk dikey dilim): tür editörü, uyumlu ana gezegen, YZ başlangıçları, şablonlar | KISMEN: F2.0-06 TAMAMLANDI; F2.0-03/04/05/07 KISMEN (besin, biyom, YZ davranışı, tür görseli ve gerçek cihaz yok). Sistem/gezegen editörü, mimari şablonlar, din/kültür şeması bu dilimde yok |
| 3–13 | Uygulama yok | BEKLİYOR |
