namespace Pillowfund.Api;

/// <summary>Response of <c>GET /api/health</c>.</summary>
/// <param name="Status">Always <c>ok</c> when the API is reachable.</param>
public sealed record HealthResponse(string Status);

internal static class HealthEndpoints
{
    public static IEndpointRouteBuilder MapHealthEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/api/health", () => TypedResults.Ok(new HealthResponse("ok")))
            .WithName("GetHealth")
            .WithTags("Health");
        return routes;
    }
}
