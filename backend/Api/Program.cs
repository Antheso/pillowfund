using Amazon.Lambda.AspNetCoreServer.Hosting;
using Pillowfund.Api;

var builder = WebApplication.CreateBuilder(args);

// On AWS Lambda this swaps Kestrel for the Lambda runtime, fed by API Gateway HTTP API
// events. Locally (dotnet run / watch / tests) it does nothing and Kestrel serves as usual.
builder.Services.AddAWSLambdaHosting(LambdaEventSource.HttpApi);
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseSecurityHeaders();
app.MapOpenApi("/api/openapi/{documentName}.json");
app.MapHealthEndpoints();

app.Run();

/// <summary>Entry point, public so integration tests can host the app with WebApplicationFactory.</summary>
public partial class Program;
