# Public experiment Gallery

The hosted app publishes immutable worksheet definitions, including default control values. A publication excludes current run answers and local Project links. Readers can browse, run and download worksheets anonymously. The publisher can remove a publication in **My publications**. The app stores an internal publisher identifier derived from the verified Access subject and does not display the sign-in identity.

## Enable on the hosted app

1. Create a D1 database and apply `apps/web/cloudflare/experiment-gallery.sql`, for example with `npx wrangler d1 execute <database-name> --remote --file apps/web/cloudflare/experiment-gallery.sql`. Bind the database to the app Pages project as `MATH3D_EXPERIMENTS_DB`. Use a separate database for preview. [Pages D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)
2. Configure a Cloudflare Access application for exactly `app.math3dlab.com/api/experiments/publish`. Configure its identity-provider and publisher policy. Leave `/api/experiments` and individual worksheet URLs public. Set the Pages variable `MATH3D_EXPERIMENT_PUBLISH_AUD` to this Access application's audience. Set `MATH3D_CF_ACCESS_ISSUER` to the Access team issuer already used by the hosted compute app.
3. Deploy the app and Pages Functions using the existing `npm run build:web:pages` pipeline. Keep the Pages Functions failure mode closed so an unavailable API returns an error.
4. Open **Projects Gallery → Experiments**, publish a saved or imported worksheet, and try its share link in a signed-out window. Unpublish it from the original account and check the link returns a missing-worksheet message.

The desktop and static web builds read from `https://app.math3dlab.com` and use the hosted Builder for publishing. To test against a separate hosted app, set `VITE_MATH3D_EXPERIMENT_GALLERY_ORIGIN` when building the renderer. The same-origin publishing route requires a verified publisher identity. A signed-in publisher can create up to twelve new publications per UTC day. Repeating an identical upload returns the existing publication.
