<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Page not found — Milestone Escrow</title>
    <link rel="stylesheet" href="${pageContext.request.contextPath}/css/tokens.css">
    <link rel="stylesheet" href="${pageContext.request.contextPath}/css/components.css">
</head>
<body>
<main class="auth">
    <div class="auth__column">
        <div class="auth__head">
            <span class="app-brand__mark" aria-hidden="true">ME</span>
            <h1 class="page-title">That page does not exist</h1>
            <p class="auth__lede">Check the address, or go back to the start.</p>
        </div>
        <a class="btn btn--primary btn--lg" href="${pageContext.request.contextPath}/">Go to the home page</a>
    </div>
</main>
</body>
</html>
