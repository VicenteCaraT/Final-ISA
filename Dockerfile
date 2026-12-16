FROM node:24.18.0-bookworm-slim AS frontend
WORKDIR /workspace
ENV CYPRESS_INSTALL_BINARY=0
COPY package.json package-lock.json ./
RUN npm ci
COPY angular.json tsconfig*.json ngsw-config.json ./
COPY build-plugins build-plugins
COPY src/main/webapp src/main/webapp
RUN npm run build

FROM eclipse-temurin:21-jdk-noble AS build
WORKDIR /workspace
COPY .mvn .mvn
COPY mvnw pom.xml sonar-project.properties checkstyle.xml package.json package-lock.json ./
RUN chmod +x mvnw
COPY src src
COPY --from=frontend /workspace/target/classes/static target/classes/static
RUN ./mvnw -B -ntp -Pprod -DskipTests -Dskip.installnodenpm -Dskip.npm package

FROM eclipse-temurin:21-jre-noble AS runtime
WORKDIR /app
RUN groupadd --gid 10001 app && useradd --uid 10001 --gid app --no-create-home app
COPY --from=build --chown=app:app /workspace/target/final-isa-*.jar app.jar
USER app
EXPOSE 8080
ENV SPRING_PROFILES_ACTIVE=prod
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
