namespace Pillowfund.Infra;

/// <summary>A deployment stage. Each stage is its own CloudFormation stack.</summary>
public sealed record DeploymentStage(string Name, bool IsProduction)
{
    public static readonly DeploymentStage Dev = new("dev", IsProduction: false);
    public static readonly DeploymentStage Prod = new("prod", IsProduction: true);
}
