# One file for every service: docker build --build-arg SERVICE=chat-service backend
# The build stage is the same for all of them, so Docker compiles the code once.
FROM eclipse-temurin:17-jdk AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2 sed -i 's/\r$//' mvnw && sh mvnw -q -B -DskipTests package

FROM eclipse-temurin:17-jre
ARG SERVICE
RUN useradd --system app
USER app
WORKDIR /app
COPY --from=build /src/${SERVICE}/target/app.jar app.jar
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC"
ENTRYPOINT ["java", "-jar", "app.jar"]
