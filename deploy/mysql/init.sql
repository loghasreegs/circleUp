-- One database per service. Tables are created by each service's Flyway migrations.
CREATE DATABASE circleup_auth CHARACTER SET utf8mb4;
CREATE DATABASE circleup_chat CHARACTER SET utf8mb4;
CREATE DATABASE circleup_notification CHARACTER SET utf8mb4;
CREATE DATABASE circleup_payment CHARACTER SET utf8mb4;
CREATE DATABASE circleup_trip CHARACTER SET utf8mb4;
GRANT ALL ON `circleup\_%`.* TO 'circleup'@'%';
