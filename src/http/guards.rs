use laravel::auth::RequestGuard;
use laravel::container::singleton;
use laravel::prelude::*;
use sha2::{Digest, Sha256};

use crate::models::{PersonalAccessToken, User};

#[singleton]
pub struct ApiTokens;

impl RequestGuard for ApiTokens {
    type User = User;

    async fn user(&self, request: &Request) -> laravel::Result<Option<User>> {
        let Some(token) = request.bearer_token() else {
            return Ok(None);
        };

        let hash = hex::encode(Sha256::digest(token));
        let Some(access) = PersonalAccessToken::first_where(PersonalAccessToken::token.eq(hash)).await? else {
            return Ok(None);
        };

        User::find(access.user_id).await
    }
}
