namespace Pillowfund.Api;

internal static class SecurityHeaders
{
    /// <summary>
    /// Baseline headers on every API response (docs/design.md, "Security and privacy").
    /// CloudFront sets the app's Content-Security-Policy and HSTS for the whole origin.
    /// </summary>
    public static IApplicationBuilder UseSecurityHeaders(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            var headers = context.Response.Headers;
            headers.XContentTypeOptions = "nosniff";
            headers.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
            headers["Referrer-Policy"] = "no-referrer";
            headers.CacheControl = "no-store";
            await next(context);
        });
}
