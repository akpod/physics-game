# Smart Signals — AI-Based Adaptive Traffic Lights (simulation)

A high-school project (Neway Challenge Academy) built as a realistic browser simulation, so it runs with no hardware.

- **3D junction** (three.js): Addis-style street with minibus taxis, Bajaj, city buses, Isuzu trucks, motorbikes,
  pedestrians on zebra crossings, signal heads, CCTV poles, day/dusk/night and rain.
- **Sense → Detect → Decide → Control → Safety**, as in the proposal:
  pole cameras render the scene, a YOLO-style detector model counts vehicles (with realistic misses, occlusion and
  class confusion), the AI scores each road with `score = vehicles × A + longest wait × B`, and hard-coded safety rules
  (minimum green, yellow, all-red, maximum wait, emergency priority) keep it safe.
- **Experiment tab**: identical traffic is fed to a fixed-timer controller and to the AI, for the three scenarios
  (light, heavy on one road, balanced), with copyable results log and CSV.

## Files
| File | What it is |
|---|---|
| `index.html` | Page, layout and styles |
| `sim.js` | Traffic engine: vehicles (IDM car-following), pedestrians, detector, controllers, metrics |
| `view3d.js` | 3D world and CCTV rendering |
| `app.js` | UI, live simulation loop, experiment runner |

No build step: any static host works (Vercel, GitHub Pages). Run locally with `npx serve .`

Results are **simulated data**; the detector is a statistical model of YOLO, not a neural network.
