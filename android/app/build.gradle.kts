plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ir.hesabdar.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "ir.hesabdar.app"
        minSdk = 24
        targetSdk = 35
        val envVerCode = System.getenv("RELEASE_VERSION_CODE")?.toIntOrNull()
        val envVerName = System.getenv("RELEASE_VERSION_NAME")?.takeIf { it.isNotBlank() }
        versionCode = envVerCode ?: 4
        versionName = envVerName ?: "1.3.0"
    }

    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    signingConfigs {
        create("release") {
            val envStoreFile = System.getenv("RELEASE_STORE_FILE")
            val resolvedFile = if (!envStoreFile.isNullOrBlank()) {
                file(envStoreFile)
            } else {
                file("release-keystore.p12")
            }
            if (resolvedFile.exists()) {
                storeFile = resolvedFile
                storePassword = System.getenv("RELEASE_STORE_PASSWORD") ?: "hesabdar_release_2026"
                keyAlias = System.getenv("RELEASE_KEY_ALIAS") ?: "hesabdar"
                keyPassword = System.getenv("RELEASE_KEY_PASSWORD") ?: "hesabdar_release_2026"
                enableV1Signing = true
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isDebuggable = false
            val releaseSign = signingConfigs.findByName("release")
            signingConfig = if (releaseSign?.storeFile?.exists() == true) {
                releaseSign
            } else {
                signingConfigs.getByName("debug")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
