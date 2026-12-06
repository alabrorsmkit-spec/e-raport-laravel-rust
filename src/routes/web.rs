use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{app_page, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", app_page::show);
    route.get("/welcome", welcome::show);

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
