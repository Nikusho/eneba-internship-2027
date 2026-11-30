<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Tests\Support\TestDatabaseGuard;

abstract class TestCase extends BaseTestCase
{
    /**
     * Boot the app, then check the database settings before any test trait
     * (RefreshDatabase, …) gets a chance to connect.
     */
    public function createApplication()
    {
        $app = parent::createApplication();

        TestDatabaseGuard::check($app, static::class);

        return $app;
    }
}
