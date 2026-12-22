using System.Data;
using Microsoft.Data.SqlClient;
using NexusServer.Auth;
using NexusServer.Data;
using NexusServer.Endpoints;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DictionaryKeyPolicy = System.Text.Json.JsonNamingPolicy.CamelCase;
});

var configuredOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy
            .SetIsOriginAllowed(origin =>
            {
                if (string.IsNullOrWhiteSpace(origin)) return false;
                if (configuredOrigins.Contains(origin, StringComparer.OrdinalIgnoreCase)) return true;
                if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri)) return false;
                var host = uri.Host.ToLowerInvariant();
                return host == "localhost"
                    || host == "127.0.0.1"
                    || host.EndsWith(".github.io")
                    || host.EndsWith(".vercel.app")
                    || host.EndsWith(".pages.dev")
                    || host.EndsWith(".trycloudflare.com");
            })
            .AllowAnyHeader()
            .AllowAnyMethod());
});

var connectionString = builder.Configuration.GetConnectionString("NexusDb")
    ?? throw new InvalidOperationException("Connection string 'NexusDb' not found.");

await SchemaInitializer.EnsureLeaseBillingTablesAsync(connectionString);

builder.Services.AddScoped<IDbConnection>(_ => new SqlConnection(connectionString));
builder.Services.AddSingleton<SecurityService>();
builder.Services.AddHttpClient();

var app = builder.Build();

app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapAuthEndpoints();
app.MapPublicEndpoints();
app.MapCustomerEndpoints();
app.MapLandlordEndpoints();
app.MapAdminEndpoints();
app.MapAiEndpoints();

app.Map("/api/{**rest}", () => Results.NotFound(new { message = "API endpoint không tồn tại." }));
app.MapFallbackToFile("index.html");

app.Run();
