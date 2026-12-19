# syntax=docker/dockerfile:1

# --- Build: Java 17 matches <java.version> in pom.xml ---
FROM maven:3.9.9-eclipse-temurin-17 AS build
WORKDIR /workspace

# Dependencies in their own layer, so source-only changes rebuild quickly
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
# mvnw is committed without its executable bit
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline

# The React build is already committed under src/main/resources/static/app, so Node is not needed
COPY src/ src/
RUN ./mvnw -B package -DskipTests

# --- Runtime ---
FROM eclipse-temurin:17-jre-alpine
WORKDIR /app

RUN addgroup -S escrow && adduser -S escrow -G escrow
# Packaging is an executable WAR (the JSP views need it); java -jar runs it like a JAR
COPY --from=build /workspace/target/milestone-escrow-*.war app.war
USER escrow

ENV SPRING_PROFILES_ACTIVE=prod
EXPOSE 8080

# Shell form expands $PORT; exec makes java PID 1 so it receives SIGTERM
ENTRYPOINT ["sh", "-c", "exec java -XX:MaxRAMPercentage=75 -Dserver.port=${PORT:-8080} -jar app.war"]
