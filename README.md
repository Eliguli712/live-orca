# Live Orca

Interactive skeletal anatomy and measured-motion exhibit. The browser source is in `public/`. Run `node build.mjs` to prepare the static `dist/` directory served by Vercel.

The model is specimen MSNUP C-301 from the Natural History Museum, University of Pisa. Scanning by Gaia Caneve and Marco Merella, editing by Marco Merella, and STL publication by SimoneFarina77. Specimen, motion-data, and audio credits are recorded in the exhibit and its data manifests.

The geometry, motion and acoustic assets are served from versioned repository files. The old deployment-based asset origin was retired. All 2,486,130 facets are retained from the checked museum STL. The recovered viewer uses a rigid registration to the archived articulated preview and estimates 44 display-joint assignments. Native patch coefficients were rebuilt from the registered scan normals. The calibrated DTAG track and all 144 listening recordings match the archived SHA-256 manifests. Legacy live-voxel payloads are temporarily unavailable.

The optional cubic tank displays a bounded, illustrative semi-Lagrangian flow with pressure projection and advected wake markers. Visual acoustic returns use the current recording spectrum, an inferred body envelope and mirrored sources at the six cube faces. The original recording is preserved. Visitor activity uses a separate service in `visitor-service/` and a private data store. Presence reflects recent visible tabs, and totals count participating page views from launch.

The gallery starts with the coloured scan and adaptive refinement up to the full 2B factored surface. The viewport reports how many triangles it currently submits. The spine light effect follows the pose solver’s guide nodes and parent–child edges, with interpolated lights along the axial chain. Overlay opacity starts at 0.5 and is adjustable from the viewer toolbar.
