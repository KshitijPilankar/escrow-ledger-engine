<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Milestone Escrow - Health</title>
    <link rel="stylesheet" href="${pageContext.request.contextPath}/css/tokens.css">
    <link rel="stylesheet" href="${pageContext.request.contextPath}/css/components.css">
</head>
<body>
<main class="auth">
    <div class="auth__column">
        <div class="panel panel--stack">
            <div class="section-head">
                <h1 class="section-title">System health</h1>
                <span class="demo-tag">DEV SMOKE PAGE</span>
            </div>
            <p class="page-subtitle"><c:out value="${statusMessage}" /></p>
        </div>
    </div>
</main>
</body>
</html>
