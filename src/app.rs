use laravel::foundation::ApplicationBuilder;
use laravel::head::Head;
use laravel::{Application, inertia, model};

use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_head(|head, _| {
            head.defaults(
                Head::new()
                    .title("E-Rapor SMK IT AL-ABROR")
                    .title_template("%s · E-Rapor SMK IT AL-ABROR")
                    .application_name("E-Rapor SMK IT AL-ABROR"),
            );
        })
        .with_migrations(laravel::db::migrations!("database/migrations"))
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_middleware(|middleware, _| {
            // Di belakang proxy Railway: percaya X-Forwarded-* agar IP klien
            // dan skema URL (https) terbaca benar.
            middleware.trust_proxies(["*"]);
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
