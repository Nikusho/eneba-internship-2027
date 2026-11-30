<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Tests\Support\TestDatabaseGuard;

abstract class TestCase extends BaseTestCase
{
    /**
     * Database tests (RefreshDatabase) run against the demo data from DatabaseSeeder. The schema
     * is rebuilt and seeded once per run, and each test is rolled back afterwards.
     */
    protected bool $seed = true;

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
