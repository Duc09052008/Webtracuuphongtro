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

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

var connectionString = builder.Configuration.GetConnectionString("NexusDb")
    ?? throw new InvalidOperationException("Connection string 'NexusDb' not found.");

await SchemaInitializer.EnsureLeaseBillingTablesAsync(connectionString);

builder.Services.AddScoped<IDbConnection>(_ => new SqlConnection(connectionString));
builder.Services.AddSingleton<SecurityService>();

var app = builder.Build();

app.UseCors();
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapAuthEndpoints();
app.MapPublicEndpoints();
app.MapCustomerEndpoints();
app.MapLandlordEndpoints();
app.MapAdminEndpoints();

app.Map("/api/{**rest}", () => Results.NotFound(new { message = "API endpoint không tồn tại." }));
app.MapFallbackToFile("index.html");

app.Run();
