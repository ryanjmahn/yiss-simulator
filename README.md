# YISS Simulator

Walk around Yongsan International School of Seoul in your browser: a 3D campus with the streets, station and hills around it.

![The campus in autumn, seen from above the gate](docs/campus.jpg)

> **Unofficial student project.** Not made, run or endorsed by Yongsan International School of Seoul.

## What you can do

- **Explore the campus on foot**, from the gate and the winding staircase to the field and tennis courts.
- **Go inside:** the main lobby, the cafeteria (by lift), the auditorium, the main gym and the pool. The auditorium and Athletic Building doors face each other on the deck at the foot of the field stairs.
- **Find 13 places** and collect journal entries about school life.
- **Play three missions:** Late for Class, Penalty Kicks and Bus Run.
- **Drive a yellow school bus** out of the gate and along Itaewon-ro.
- **Open the map**, an illustrated drawing of the campus and the neighbourhood.
- **Play on a phone** with touch controls.

| | |
|---|---|
| ![The staircase up to the main entrance](docs/stairs.jpg) | ![Walking past the bus court](docs/play.jpg) |
| ![The cafeteria](docs/cafeteria.jpg) | ![The illustrated campus map](docs/map.jpg) |
| ![The main gym](docs/gym.jpg) | ![The pool](docs/pool.jpg) |
| ![The auditorium](docs/auditorium.jpg) | |

## Run it

You need a recent version of [Node.js](https://nodejs.org).

```sh
git clone https://github.com/ryanjmahn/yiss-simulator.git
cd yiss-simulator
npm install
npm run dev
```

Then open the address it prints. Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Builds the site into `dist/` |
| `npm run preview` | Serves the built site |

## Controls

| Key | Action |
|---|---|
| W A S D or arrows | Walk or drive |
| Mouse | Look around |
| Shift | Run |
| Space | Jump |
| E | Use: doors, lift, bus |
| M | Map |
| J | Journal |
| Esc | Menu |

## How it is built

Plain JavaScript modules with [three.js](https://threejs.org) and [Vite](https://vite.dev). There is no game engine, and there are no model files: buildings, trees and vehicles are all generated in code.

| Folder | Contents |
|---|---|
| `src/world/` | Terrain, campus, streets, neighbourhood, trees, sky |
| `src/world/interior/` | Rooms you can enter |
| `src/game/` | Player, camera, bus, missions, sound |
| `src/ui/` | Menus, journal, illustrated map |
| `public/data/` | Map data: outlines, roads, heights |
| `public/content/` | Text about the school, with sources |
| `test/` | Tests |

## How accurate is it?

Buildings, roads and paths follow open map data and were checked by eye against public aerial and street photos. About 200 nearby roofs, the campus layout and some road markings were traced from aerial photos. No photos are included. Some things are estimates: several building heights, the size and layout of the rooms indoors, traffic light timing, and the backs of neighbouring buildings. It is always autumn, on purpose.

There are no real people in it. Offices, private areas and security features are left out.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [Open Database License](https://opendatacommons.org/licenses/odbl/). `public/data/world.json` is derived from it and is available under the same licence.
- Extra building outlines from the [Overture Maps Foundation](https://docs.overturemaps.org/attribution/) (source dataset [doi:10.5281/zenodo.8174931](https://doi.org/10.5281/zenodo.8174931)).
- Elevation from [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/).
- Fonts: Barlow Condensed and IBM Plex Mono.
- Inspired by [GT Simulator](https://ramblin-ten.vercel.app/) by @anikethcheluva.
