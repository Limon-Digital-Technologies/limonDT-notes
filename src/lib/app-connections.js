export async function connectAppForUser(client, userId, appId) {
  const { error } = await client
    .from("user_app_connections")
    .upsert(
      { user_id: userId, app_id: appId, last_seen_at: new Date().toISOString() },
      { onConflict: "user_id,app_id" },
    );

  if (error) throw new Error(`Не удалось подключить приложение к аккаунту: ${error.message}`);
}

export async function fetchConnectedApps(client, userId) {
  const { data: connections, error: connectionError } = await client
    .from("user_app_connections")
    .select("app_id")
    .eq("user_id", userId);

  if (connectionError) {
    throw new Error(`Не удалось загрузить подключённые приложения: ${connectionError.message}`);
  }
  if (!Array.isArray(connections)) {
    throw new Error("Список подключённых приложений пришёл в неизвестном формате.");
  }
  if (connections.length === 0) return [];

  const appIds = connections.map((connection) => connection.app_id);
  const { data: apps, error: appsError } = await client
    .from("app_catalog")
    .select("id,name,icon_text,color")
    .in("id", appIds)
    .order("sort_order")
    .order("name");

  if (appsError) throw new Error(`Не удалось загрузить сведения о приложениях: ${appsError.message}`);
  if (!Array.isArray(apps)) throw new Error("Каталог подключённых приложений пришёл в неизвестном формате.");
  return apps;
}
