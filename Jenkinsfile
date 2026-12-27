
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    environment {
        AWS_REGION = 'ap-south-1'
        EKS_CLUSTER = 'blog-eks'
        K8S_NAMESPACE = 'blogapp'

        FRONTEND_REPO = 'blog-frontend'
        BACKEND_REPO = 'blog-backend'

        FRONTEND_DEPLOYMENT = 'blog-frontend'
        BACKEND_DEPLOYMENT = 'blog-backend'

        FRONTEND_CONTAINER = 'blog-frontend'
        BACKEND_CONTAINER = 'blog-backend'

        TRIVY_EXIT_CODE = '1'
    }

    stages {

        // 1. CHECKOUT

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.IMAGE_TAG =
                        "${env.BUILD_NUMBER}-${env.GIT_COMMIT.take(7)}"

                    echo "Building image version: ${env.IMAGE_TAG}"
                }
            }
        }

        // 2. BUILD AND TEST

        stage('Build and Test') {
            steps {
                sh '''
                    set -eu

                    echo "Building Frontend"

                    cd frontend

                    node --version
                    npm --version

                    npm ci
                    npm run build

                    echo "Frontend build completed"

                    cd ../backend

                    echo "Installing Backend Dependencies"

                    npm ci

                    echo "Running Backend Tests"

                    npm test --if-present

                    echo "Build and Test completed"
                '''
            }
        }

        // 3. SONARQUBE FRONTEND ANALYSIS

        stage('SonarQube Frontend Analysis') {
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'

                    withSonarQubeEnv('SonarQube') {

                        withCredentials([
                            string(
                                credentialsId: 'sonar-frontend-token',
                                variable: 'SONAR_TOKEN'
                            )
                        ]) {

                            withEnv(["PATH+SONAR=${scannerHome}/bin"]) {

                                sh '''
                                    set -eu
                                    set +x

                                    cd frontend

                                    sonar-scanner \
                                      -Dsonar.projectKey=blogapp-frontend \
                                      -Dsonar.projectName="Blog App Frontend" \
                                      -Dsonar.sources=. \
                                      -Dsonar.exclusions="**/node_modules/**,**/dist/**" \
                                      -Dsonar.host.url="$SONAR_HOST_URL" \
                                      -Dsonar.token="$SONAR_TOKEN"
                                '''
                            }
                        }
                    }
                }
            }
        }

        // 4. FRONTEND QUALITY GATE

        stage('Frontend Quality Gate') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    waitForQualityGate(
                        abortPipeline: true
                    )
                }
            }
        }

        // 5. SONARQUBE BACKEND ANALYSIS

        stage('SonarQube Backend Analysis') {
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'

                    withSonarQubeEnv('SonarQube') {

                        withCredentials([
                            string(
                                credentialsId: 'sonar-backend-token',
                                variable: 'SONAR_TOKEN'
                            )
                        ]) {

                            withEnv(["PATH+SONAR=${scannerHome}/bin"]) {

                                sh '''
                                    set -eu
                                    set +x

                                    cd backend

                                    sonar-scanner \
                                      -Dsonar.projectKey=blogapp-backend \
                                      -Dsonar.projectName="Blog App Backend" \
                                      -Dsonar.sources=. \
                                      -Dsonar.exclusions="**/node_modules/**" \
                                      -Dsonar.host.url="$SONAR_HOST_URL" \
                                      -Dsonar.token="$SONAR_TOKEN"
                                '''
                            }
                        }
                    }
                }
            }
        }

        // 6. BACKEND QUALITY GATE

        stage('Backend Quality Gate') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    waitForQualityGate(
                        abortPipeline: true
                    )
                }
            }
        }

        // 7. DOCKER BUILD

        stage('Docker Build') {
            steps {
                sh '''
                    set -eu

                    docker build \
                      -t blog-frontend:${IMAGE_TAG} \
                      ./frontend

                    docker build \
                      -t blog-backend:${IMAGE_TAG} \
                      ./backend

                    echo "Docker images built successfully"

                    docker images
                '''
            }
        }

        // 8. TRIVY SECURITY SCAN

        stage('Trivy Security Scan') {
            steps {
                sh '''
                    set -eu

                    echo "Scanning Frontend Image"

                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code ${TRIVY_EXIT_CODE} \
                      blog-frontend:${IMAGE_TAG}

                    echo "Scanning Backend Image"

                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code ${TRIVY_EXIT_CODE} \
                      blog-backend:${IMAGE_TAG}

                    echo "Trivy scanning completed"
                '''
            }
        }

        // 9. ECR LOGIN AND PUSH

        stage('Push Images to ECR') {
            steps {
                sh '''
                    set -eu

                    ACCOUNT_ID=$(aws sts get-caller-identity \
                      --query Account \
                      --output text)

                    ECR_REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

                    echo "Logging into Amazon ECR"

                    aws ecr get-login-password \
                      --region ${AWS_REGION} |
                    docker login \
                      --username AWS \
                      --password-stdin ${ECR_REGISTRY}

                    echo "Tagging Frontend Image"

                    docker tag \
                      blog-frontend:${IMAGE_TAG} \
                      ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}

                    echo "Tagging Backend Image"

                    docker tag \
                      blog-backend:${IMAGE_TAG} \
                      ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}

                    echo "Pushing Frontend Image"

                    docker push \
                      ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}

                    echo "Pushing Backend Image"

                    docker push \
                      ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                '''
            }
        }

        // 10. EKS DEPLOYMENT

        stage('Deploy to EKS') {
            steps {
                sh '''
                    set -eu

                    export KUBECONFIG=/var/lib/jenkins/.kube/config

                    ACCOUNT_ID=$(aws sts get-caller-identity \
                      --query Account \
                      --output text)

                    ECR_REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

                    echo "Updating Frontend Deployment"

                    kubectl set image \
                      deployment/${FRONTEND_DEPLOYMENT} \
                      ${FRONTEND_CONTAINER}=${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG} \
                      -n ${K8S_NAMESPACE}

                    echo "Updating Backend Deployment"

                    kubectl set image \
                      deployment/${BACKEND_DEPLOYMENT} \
                      ${BACKEND_CONTAINER}=${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG} \
                      -n ${K8S_NAMESPACE}
                '''
            }
        }

        // 11. DEPLOYMENT VALIDATION

        stage('Deployment Validation') {
            steps {
                sh '''
                    set -eu

                    export KUBECONFIG=/var/lib/jenkins/.kube/config

                    echo "Validating Frontend Rollout"

                    kubectl rollout status \
                      deployment/${FRONTEND_DEPLOYMENT} \
                      -n ${K8S_NAMESPACE} \
                      --timeout=300s

                    echo "Validating Backend Rollout"

                    kubectl rollout status \
                      deployment/${BACKEND_DEPLOYMENT} \
                      -n ${K8S_NAMESPACE} \
                      --timeout=300s

                    echo "Checking Kubernetes Pods"

                    kubectl get pods -n ${K8S_NAMESPACE}

                    echo "Checking Kubernetes Services"

                    kubectl get svc -n ${K8S_NAMESPACE}

                    echo "Checking Deployment Images"

                    kubectl get deployments -n ${K8S_NAMESPACE} \
                      -o wide

                    echo "Deployment validation successful"
                '''
            }
        }
    }

    post {

        success {
            echo '''
            ==========================================
                 BLOG APPLICATION CI/CD SUCCESS
            ==========================================
            Frontend: Deployed
            Backend: Deployed
            SonarQube: Quality Gates Passed
            Trivy: Security Scan Passed
            ECR: Images Published
            EKS: Deployment Validated
            ==========================================
            '''
        }

        failure {
            echo '''
            ==========================================
                 BLOG APPLICATION CI/CD FAILED
            ==========================================
            Check Jenkins Console Output.
            Identify the failed stage and resolve it.
            ==========================================
            '''
        }

        always {
            echo "Pipeline execution completed."
        }
    }
}
