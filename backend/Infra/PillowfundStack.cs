using Amazon.CDK;
using Constructs;

namespace Pillowfund.Infra;

/// <summary>
/// Everything one stage needs. Resources arrive in build step 9 (see docs/design.md,
/// "Infrastructure and delivery"): DynamoDB table with point-in-time recovery, the API
/// Lambda (arm64) behind an HTTP API with throttling, S3 + CloudFront for the app,
/// least-privilege IAM, 30-day log retention, and the $10 AWS Budgets alert.
/// </summary>
public sealed class PillowfundStack : Stack
{
    public PillowfundStack(Construct scope, string id, DeploymentStage stage, IStackProps props)
        : base(scope, id, props)
    {
        ArgumentNullException.ThrowIfNull(stage);

        Amazon.CDK.Tags.Of(this).Add("project", "pillowfund");
        Amazon.CDK.Tags.Of(this).Add("stage", stage.Name);
    }
}
