# Factions & Bosses — Minecraft Showcase

A static-site showcase built from the supplied faction notes and the Jörmungandr, Factions, and Surtr datapack/resource-pack archives.

## Preview locally

The 3D viewers use ES modules and load local JSON/PNG assets, so serve the folder over HTTP rather than opening `index.html` as a `file://` URL.

```bash
cd Minecraft-World-Showcase
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser with WebGL enabled. The viewer imports Three.js and OrbitControls from jsDelivr, so an internet connection is needed for those two library files. All project models and textures are bundled locally.

## Publish with GitHub Pages

1. Upload the contents of this folder to the root of the repository (keep the `assets` folder structure intact).
2. Commit and push the files to the branch used by GitHub Pages.
3. In repository Settings → Pages, select that branch and the `/ (root)` directory.
4. Open the Pages URL after the deployment completes.

## Included sections

- **Factions:** lore, three faction armor progressions, full-set effects, world boss changes, and the resource-drop chances specified in the faction notes.
- **Jörmungandr:** all three documented states, summon ritual, phase-by-phase health/length/damage data, reward information, and a rotatable model excerpt beside a standard 1.8-block Steve scale figure.
- **Surtr:** all three phases, summon requirements, phase-specific health and environmental-damage values, the model with its separate lower jaw, and the Infernal Ragnarök armor / Crown of Muspelheim preview.

## Model notes

- Boss geometry and textures are extracted from the supplied resource packs and bundled under `assets/models` and `assets/textures`.
- Jörmungandr is too long to fit in a useful single preview, so its viewer presents the head and a representative connected body excerpt. The excerpt switches to the appropriate texture/model family for each state.
- Surtr's head and jaw are separate source models and are both attached in the face and full-body views. The jaw has not been replaced with an approximation.
- The viewer poses are static reconstructions from the datapack's model display scales and attachment heights; they are not captured in-game animations.
- Surtr's Phase II/III clearance height is labelled as an estimate because the source gives the Phase-I 62-block clearance envelope and the later 1.2× model scale, but no separate formal height attribute.
- The 3D Steve reference is a standard block-proportioned 1.8-block figure.
- Surtr's animated Phase III texture is shown as a still frame rather than flashing.
- The custom armor geometry supplied for Surtr is the helmet/crown model. The other armor pieces are described using the set's netherite base and trim details.

## Source versions

- Jörmungandr datapack v20.15; resource pack v20.1
- Factions datapack v2.4; resource pack v2.0
- Surtr datapack v3.10; resource pack v2.16
- Faction lore and tier descriptions from the supplied pasted Markdown notes

Where a source did not define a value (for example, the Warden Heart probability or a formal model height), the page labels it as unspecified or an estimate rather than filling it in.
