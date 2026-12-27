pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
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

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    def commitHash = sh(
                        script: 'git rev-parse --short=7 HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${commitHash}"

                    echo "Git commit: ${commitHash}"
                    echo "Build number: ${env.BUILD_NUMBER}"
                    echo "Image version: ${env.IMAGE_TAG}"
                }
            }
        }

        stage('Build and Test') {
            steps {
                sh '''
                    set -eu

                    echo "Building and testing frontend..."

                    cd frontend

                    npm ci

                    # Run frontend tests and generate LCOV coverage
                    npm test -- --run --coverage

                    # Build frontend
                    npm run build

                    echo "Frontend build and tests completed."

                    cd ../backend

                    echo "Installing backend dependencies..."
                    npm ci

                    echo "Running backend tests..."
                    npm test --if-present

                    echo "Backend build and tests completed."
                '''
            }
        }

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
                                      -Dsonar.exclusions="**/node_modules/**,**/dist/**,**/build/**,**/coverage/**" \
                                      -Dsonar.javascript.lcov.reportPaths=coverage/lcov.info \
                                      -Dsonar.host.url="$SONAR_HOST_URL" \
                                      -Dsonar.token="$SONAR_TOKEN"
                                '''
                            }
                        }
                    }
                }
            }
        }

        stage('Frontend Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }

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
                                      -Dsonar.exclusions="**/node_modules/**,**/coverage/**" \
                                      -Dsonar.host.url="$SONAR_HOST_URL" \
                                      -Dsonar.token="$SONAR_TOKEN"
                                '''
                            }
                        }
                    }
                }
            }
        }

        stage('Backend Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }

        stage('Docker Build') {
            steps {
                sh '''
                    set -eu

                    echo "Building frontend Docker image..."

                    docker build \
                      -t ${FRONTEND_REPO}:${IMAGE_TAG} \
                      ./frontend

                    echo "Building backend Docker image..."

                    docker build \
                      -t ${BACKEND_REPO}:${IMAGE_TAG} \
                      ./backend

                    echo "Docker images built successfully."
                '''
            }
        }

        stage('Trivy Security Scan') {
            steps {
                sh '''
                    set -eu

                    echo "Scanning frontend image..."

                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code ${TRIVY_EXIT_CODE} \
                      ${FRONTEND_REPO}:${IMAGE_TAG}

                    echo "Scanning backend image..."

                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code ${TRIVY_EXIT_CODE} \
                      ${BACKEND_REPO}:${IMAGE_TAG}

                    echo "Security scans completed."
                '''
            }
        }

        stage('Push Images to ECR') {
            steps {
                sh '''
                    set -eu

                    echo "Getting AWS account ID..."

                    ACCOUNT_ID=$(aws sts get-caller-identity \
                      --query Account \
                      --output text)

                    ECR_REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

                    echo "Logging in to Amazon ECR..."

                    aws ecr get-login-password \
                      --region "${AWS_REGION}" | \
                      docker login \
                      --username AWS \
                      --password-stdin "${ECR_REGISTRY}"

                    echo "Tagging frontend image..."

                    docker tag \
                      ${FRONTEND_REPO}:${IMAGE_TAG} \
                      ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}

                    echo "Tagging backend image..."

                    docker tag \
                      ${BACKEND_REPO}:${IMAGE_TAG} \
                      ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}

                    echo "Pushing frontend image..."

                    docker push \
                      ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}

                    echo "Pushing backend image..."

                    docker push \
                      ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}

                    echo "ECR image push completed."
                '''
            }
        }

        stage('Deploy to EKS') {
            steps {
                sh '''
                    set -eu

                    ACCOUNT_ID=$(aws sts get-caller-identity \
                      --query Account \
                      --output text)

                    ECR_REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

                    echo "Configuring EKS access..."

                    mkdir -p "${WORKSPACE}/.kube"

                    export KUBECONFIG="${WORKSPACE}/.kube/config"

                    aws eks update-kubeconfig \
                      --region "${AWS_REGION}" \
                      --name "${EKS_CLUSTER}" \
                      --kubeconfig "${KUBECONFIG}"

                    echo "Checking Kubernetes access..."

                    kubectl get nodes

                    echo "Deploying frontend..."

                    kubectl set image \
                      deployment/${FRONTEND_DEPLOYMENT} \
                      ${FRONTEND_CONTAINER}=${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG} \
                      -n ${K8S_NAMESPACE}

                    echo "Deploying backend..."

                    kubectl set image \
                      deployment/${BACKEND_DEPLOYMENT} \
                      ${BACKEND_CONTAINER}=${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG} \
                      -n ${K8S_NAMESPACE}

                    echo "EKS deployment commands completed."
                '''
            }
        }

        stage('Deployment Validation') {
            steps {
                sh '''
                    set -eu

                    export KUBECONFIG="${WORKSPACE}/.kube/config"

                    echo "Checking frontend rollout..."

                    kubectl rollout status \
                      deployment/${FRONTEND_DEPLOYMENT} \
                      -n ${K8S_NAMESPACE} \
                      --timeout=300s

                    echo "Checking backend rollout..."

                    kubectl rollout status \
                      deployment/${BACKEND_DEPLOYMENT} \
                      -n ${K8S_NAMESPACE} \
                      --timeout=300s

                    echo "Checking application pods..."

                    kubectl get pods \
                      -n ${K8S_NAMESPACE} \
                      -o wide

                    echo "Checking application services..."

                    kubectl get services \
                      -n ${K8S_NAMESPACE}

                    echo "Deployment validation completed successfully."
                '''
            }
        }
    }

    post {
        success {
            echo 'CI/CD Pipeline completed successfully!'
            echo 'Application deployed and validated on Amazon EKS.'
        }

        failure {
            echo 'CI/CD Pipeline failed. Check the Console Output for details.'
        }

        always {
            echo 'Pipeline execution finished.'
        }
    }
}
