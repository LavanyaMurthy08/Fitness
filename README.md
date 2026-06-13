# Fitness Planner Application

## Project Overview

The Fitness Planner Application is a serverless web application hosted on AWS. It allows users to enter fitness-related information such as age, weight, height, activity level, and fitness goals. The application generates a personalized fitness plan and stores user data in Amazon DynamoDB.

## Architecture

Frontend (AWS Amplify)
↓
API Gateway
↓
AWS Lambda
↓
Amazon DynamoDB

## AWS Services Used

### AWS Amplify

* Hosts the frontend application.
* Automatically deploys updates from GitHub.

### Amazon API Gateway

* Provides REST API endpoints.
* Receives requests from the frontend.

### AWS Lambda

* Processes fitness data.
* Calculates fitness-related information.
* Stores records in DynamoDB.

### Amazon DynamoDB

* Stores user fitness plans and submitted form data.

### AWS IAM

* Manages permissions between Lambda and DynamoDB.

### Amazon CloudWatch

* Monitors Lambda execution logs.

## Features

* User-friendly fitness form.
* Personalized fitness plan generation.
* Serverless backend architecture.
* Automatic cloud deployment.
* Secure data storage using DynamoDB.

## DynamoDB Table Structure

Table Name: FitnessPlans

| Attribute     | Type   |
| ------------- | ------ |
| planId        | String |
| createdAt     | String |
| name          | String |
| age           | Number |
| heightCm      | Number |
| weightKg      | Number |
| goal          | String |
| activityLevel | String |
| generatedPlan | Map    |

## Deployment Steps

### Frontend Deployment

1. Push source code to GitHub.
2. Connect repository to AWS Amplify.
3. Deploy the application.

### Backend Deployment

1. Create DynamoDB table named `FitnessPlans`.
2. Create Lambda function `save-fitness-plan`.
3. Configure IAM permissions.
4. Create API Gateway endpoint.
5. Connect frontend with API Gateway.

## API Endpoint

POST /save-plan

Example Request:

{
"name": "User",
"age": 22,
"heightCm": 170,
"weightKg": 65,
"goal": "Fat Loss"
}

Example Response:

{
"message": "Saved successfully",
"planId": "generated-uuid"
}

## Author

Lavanya Srinivasa

## Region

AWS Region: us-east-1 (N. Virginia)

## Project Status

Completed and deployed using AWS Amplify, API Gateway, Lambda, and DynamoDB.
