use laravel::db::seeder;
use laravel::model::create;

use crate::models::{TahunAjaran, User, UserRole};

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    let admin = match User::first_where(User::username.eq("admin".to_string())).await? {
        Some(u) => u,
        None => {
            create!(User {
                name: "Administrator",
                email: "admin@smkitalabror.local",
                username: Some("admin".to_string()),
                password: "admin12345",
            })
            .await?
        }
    };

    if UserRole::query()
        .filter(UserRole::user_id.eq(admin.id) & UserRole::role.eq("admin".to_string()))
        .first()
        .await?
        .is_none()
    {
        create!(UserRole {
            user_id: admin.id,
            role: "admin",
        })
        .await?;
    }

    if TahunAjaran::query().get().await?.is_empty() {
        create!(TahunAjaran {
            nama: "2026/2027".to_string(),
            is_active: true,
        })
        .await?;
    }

    Ok(())
}
