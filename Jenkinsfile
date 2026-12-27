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

        TRIVY_EXIT_CODE = '1'
    }

    stages {

        // ==========================================
        // 1. CHECKOUT
        // ==========================================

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

        // ==========================================
        // 2. BUILD AND TEST
        // ==========================================

        stage('Build and Test') {
            steps {
                sh '''
                    set -eu

                    echo "Building frontend..."

                    cd frontend
                    npm ci
                    npm run build

                    echo "Building and testing backend..."

                    cd ../backend
                    npm ci
                    npm test --if-present

                    echo "Build and test completed."
                '''
            }
        }

        // ==========================================
        // 3. SONARQUBE FRONTEND ANALYSIS
        // ==========================================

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
                                      -Dsonar.host.url="$SONAR_HOST_URL" \
                                      -Dsonar.token="$SONAR_TOKEN"
                                '''
                            }
                        }
                    }
                }
            }
        }

        // ==========================================
        // 4. FRONTEND QUALITY GATE
        // ==========================================

        stage('Frontend Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    script {
                        def qualityGate = waitForQualityGate(
                            abortPipeline: true,
                            credentialsId: 'sonarqube-quality-gate-token'
                        )

                        echo "Frontend Quality Gate Status: ${qualityGate.status}"

                        if (qualityGate.status != 'OK') {
                            error "Frontend Quality Gate failed: ${qualityGate.status}"
                        }
                    }
                }
            }
        }

        // ==========================================
        // 5. SONARQUBE BACKEND ANALYSIS
        // ==========================================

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

        // ==========================================
        // 6. BACKEND QUALITY GATE
        // ==========================================

        stage('Backend Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    script {
                        def qualityGate = waitForQualityGate(
                            abortPipeline: true,
                            credentialsId: 'sonarqube-quality-gate-token'
                        )

                        echo "Backend Quality Gate Status: ${qualityGate.status}"

                        if (qualityGate.status != 'OK') {
                            error "Backend Quality Gate failed: ${qualityGate.status}"
                        }
                    }
                }
            }
        }

        // ==========================================
        // 7. DOCKER BUILD
        // ==========================================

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

        // ==========================================
        // 8. TRIVY SECURITY SCAN
        // ==========================================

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

        // ==========================================
        // 9. PUSH IMAGES TO AMAZON ECR
        // ==========================================

        stage('Push Images to ECR') {
            steps {
                sh '''
                    set -eu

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

        // ==========================================
        // 10. DEPLOY TO AMAZON EKS
        // ==========================================

        stage('Deploy to EKS') {
            steps {
                sh '''
                    set -eu

                    ACCOUNT_ID=$(aws sts get-caller-identity \
                      --query Account \
                      --output text)

                    ECR_REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

                    export KUBECONFIG="${WORKSPACE}/.kube/config"

                    mkdir -p "${WORKSPACE}/.kube"

                    echo "Configuring EKS access..."

                    aws eks update-kubeconfig \
                      --region "${AWS_REGION}" \
                      --name "${EKS_CLUSTER}" \
                      --kubeconfig "${KUBECONFIG}"

                    echo "Checking Kubernetes access..."

                    kubectl get nodes

                    echo "Checking namespace..."

                    kubectl get namespace "${K8S_NAMESPACE}"

                    echo "Detecting frontend container name..."

                    FRONTEND_CONTAINER=$(kubectl get deployment \
                      "${FRONTEND_DEPLOYMENT}" \
                      -n "${K8S_NAMESPACE}" \
                      -o jsonpath='{.spec.template.spec.containers[0].name}')

                    if [ -z "${FRONTEND_CONTAINER}" ]; then
                        echo "ERROR: Frontend container name not found."
                        exit 1
                    fi

                    echo "Frontend container: ${FRONTEND_CONTAINER}"

                    echo "Detecting backend container name..."

                    BACKEND_CONTAINER=$(kubectl get deployment \
                      "${BACKEND_DEPLOYMENT}" \
                      -n "${K8S_NAMESPACE}" \
                      -o jsonpath='{.spec.template.spec.containers[0].name}')

                    if [ -z "${BACKEND_CONTAINER}" ]; then
                        echo "ERROR: Backend container name not found."
                        exit 1
                    fi

                    echo "Backend container: ${BACKEND_CONTAINER}"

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

        // ==========================================
        // 11. DEPLOYMENT VALIDATION
        // ==========================================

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

                    echo "Checking deployments..."

                    kubectl get deployments \
                      -n ${K8S_NAMESPACE}

                    echo "Deployment validation completed successfully."
                '''
            }
        }
    }

    // ==========================================
    // POST BUILD ACTIONS
    // ==========================================

    post {

        success {
            echo 'CI/CD Pipeline completed successfully!'
            echo 'Frontend and Backend Quality Gates passed.'
            echo 'Docker images pushed to Amazon ECR.'
            echo 'Application deployed and validated on Amazon EKS.'
        }

        failure {
            echo 'CI/CD Pipeline failed.'
            echo 'Check Jenkins Console Output for details.'
        }

        unstable {
            echo 'CI/CD Pipeline completed with unstable status.'
        }

        always {
            echo 'Pipeline execution finished.'
        }
    }
}
