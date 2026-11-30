# Live Orca

Interactive skeletal anatomy and measured-motion exhibit. The browser source is in `public/`. Run `node build.mjs` to prepare the static `dist/` directory served by Vercel.

The model is specimen MSNUP C-301 from the Natural History Museum, University of Pisa. Scanning by Gaia Caneve and Marco Merella, editing by Marco Merella, and STL publication by SimoneFarina77. Specimen, motion-data, and audio credits are recorded in the exhibit and its data manifests.

The deployment serves the tracked viewer code and data manifests locally, and requests bulky scans, motion and audio assets from the original immutable exhibit deployment at [this snapshot](https://live-orca-21kzyim8o-eliguli712.vercel.app). This preserves the existing data and checksums. Use the Vercel configuration for the same URL resolution in development and production.

The topology light effect follows the pose solver’s guide nodes and parent–child edges. Its pulse and intensity are visual effects.
