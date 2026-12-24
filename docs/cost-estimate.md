# Cost estimate (ap-southeast-1, demo scale)

Approximate monthly costs (on-demand, before free tier/discounts; verify with AWS Pricing Calculator):

| Item | Estimate |
|---|---:|
| EC2 m6i.xlarge (k3s host) | ~USD 0.24/hour |
| EC2 t4g.small (legacy VM) | ~USD 0.02/hour |
| EBS gp3 (80 GiB total) | ~USD 8/month |
| Public IPv4 (2 addresses) | ~USD 7/month |
| Lambda/SQS/SNS/DynamoDB/ECR/S3/CloudWatch at demo load | ~USD 5/month |
| Bedrock | pay-per-token |

## Totals

- **24x7 runtime:** roughly **USD 210/month**
- **office-hours schedule:** roughly **USD 70/month**

Design intentionally excludes NAT Gateway, EKS, MSK and RDS to keep demo spend low.

