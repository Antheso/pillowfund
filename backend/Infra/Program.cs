using Amazon.CDK;
using Pillowfund.Infra;

var app = new App();

// One AWS account for now, two stages. Stockholm is the nearest region to Vilnius.
// The account comes from the credentials the CLI runs with (CDK_DEFAULT_ACCOUNT).
foreach (var stage in new[] { DeploymentStage.Dev, DeploymentStage.Prod })
{
    _ = new PillowfundStack(app, $"Pillowfund-{stage.Name}", stage, new StackProps
    {
        Env = new Amazon.CDK.Environment
        {
            Account = System.Environment.GetEnvironmentVariable("CDK_DEFAULT_ACCOUNT"),
            Region = "eu-north-1",
        },
        Description = $"Pillowfund ({stage.Name})",
    });
}

app.Synth();
