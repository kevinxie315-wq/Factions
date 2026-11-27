# Factions & Boss Archive

A static GitHub Pages showcase for the Minecraft Factions datapack and the Jörmungandr / Surtr boss projects.

## Publish on GitHub Pages

1. Extract this ZIP.
2. Upload **the contents** of `Minecraft-World-Showcase/` to the root of the repository used by GitHub Pages.
3. Confirm that `index.html`, `style.css`, `showcase.js`, `tabs.js`, `model-manifest.json`, and the `assets/` folder are all at the same repository level as shown here.
4. In GitHub, open **Settings → Pages** and choose the branch and root folder used by the site.
5. Refresh the published site after the deployment finishes. A hard refresh may be needed to clear an older cached `index.html`.

## Project contents

- Three independent tabs: Factions, Jörmungandr, and Surtr.
- Expanded faction chronicle and faction descriptions.
- Three tiers of faction armor, full-set effects, and the documented armor crafting patterns.
- Original faction relic sprites for the Withered Soul, Sun Catalyst, Protector Amulet, and Warden Heart.
- Drop table without a notes column. Warden Heart is recorded as a guaranteed drop on defeat.
- Vanilla Wither, Ender Dragon, and Warden sprite panels with their faction-project health changes and behavior escalations.
- Jörmungandr and Surtr phase profiles, summoning conditions, measurements, and boss model viewers.
- Surtr face viewer includes the separate jaw geometry; the armor viewer includes the supplied Crown of Muspelheim geometry.

## 3D viewer dependencies

The Jörmungandr and Surtr model previews use Three.js 0.160.0 and OrbitControls from jsDelivr. The local model JSON and texture assets are bundled in `assets/`. The tabs are handled by `tabs.js`, which does not depend on the 3D module, so navigation still works if a browser blocks the 3D library.

The vanilla boss sprite images are loaded from external image hosts; an Internet connection is required for those images. If one host changes its image URL, replace that image URL in `index.html` with another vanilla Minecraft entity render.

## Notes on source interpretation

- The expanded faction chronicle is additional narrative text built around the faction identities and world premise supplied with the project.
- Armor recipes follow the supplied faction notes. The Protector Tier I notes call the top-center ingredient “Wither Catalyst”; that name is preserved as written.
- Phase heights that are derived from the 1.2× Surtr model-scale change remain marked as estimates in the phase table.
- Fenrir is intentionally not included.
