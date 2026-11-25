\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE
    test_customer_id uuid;
    test_service_id uuid;
    first_appointment_id uuid;
BEGIN
    -- Create temporary customer.
    INSERT INTO user_accounts (
        full_name,
        email,
        phone,
        password_hash,
        role
    )
    VALUES (
        'Validation Customer',
        'validation-' || uuid_generate_v4()::text || '@example.com',
        '00000000000',
        'test-placeholder',
        'CUSTOMER'
    )
    RETURNING id INTO test_customer_id;

    -- Create temporary service.
    INSERT INTO services (
        name,
        duration_minutes,
        price
    )
    VALUES (
        'Validation Service',
        60,
        100.00
    )
    RETURNING id INTO test_service_id;

    -- Test 1: Create a valid appointment.
    INSERT INTO appointments (
        customer_id,
        service_id,
        starts_at,
        ends_at,
        status,
        price_snapshot,
        duration_snapshot
    )
    VALUES (
        test_customer_id,
        test_service_id,
        '2099-01-05 09:00:00-03',
        '2099-01-05 10:00:00-03',
        'CONFIRMED',
        100.00,
        60
    )
    RETURNING id INTO first_appointment_id;

    RAISE NOTICE 'PASS: Valid appointment created.';

    -- Test 2: Reject overlapping active appointments.
    BEGIN
        INSERT INTO appointments (
            customer_id,
            service_id,
            starts_at,
            ends_at,
            status,
            price_snapshot,
            duration_snapshot
        )
        VALUES (
            test_customer_id,
            test_service_id,
            '2099-01-05 09:30:00-03',
            '2099-01-05 10:30:00-03',
            'PENDING',
            100.00,
            60
        );

        RAISE EXCEPTION
            'FAIL: Overlapping appointment was accepted.';

    EXCEPTION
        WHEN exclusion_violation THEN
            RAISE NOTICE
                'PASS: Overlapping appointment rejected.';
    END;

    -- Test 3: Allow consecutive appointments.
    INSERT INTO appointments (
        customer_id,
        service_id,
        starts_at,
        ends_at,
        status,
        price_snapshot,
        duration_snapshot
    )
    VALUES (
        test_customer_id,
        test_service_id,
        '2099-01-05 10:00:00-03',
        '2099-01-05 11:00:00-03',
        'PENDING',
        100.00,
        60
    );

    RAISE NOTICE 'PASS: Consecutive appointment accepted.';

    -- Test 4: Release a cancelled appointment's time slot.
    UPDATE appointments
    SET status = 'CANCELLED'
    WHERE id = first_appointment_id;

    INSERT INTO appointments (
        customer_id,
        service_id,
        starts_at,
        ends_at,
        status,
        price_snapshot,
        duration_snapshot
    )
    VALUES (
        test_customer_id,
        test_service_id,
        '2099-01-05 09:00:00-03',
        '2099-01-05 10:00:00-03',
        'CONFIRMED',
        100.00,
        60
    );

    RAISE NOTICE 'PASS: Cancelled appointment time slot reused.';

    -- Test 5: Reject an invalid appointment interval.
    BEGIN
        INSERT INTO appointments (
            customer_id,
            service_id,
            starts_at,
            ends_at,
            status,
            price_snapshot,
            duration_snapshot
        )
        VALUES (
            test_customer_id,
            test_service_id,
            '2099-01-05 12:00:00-03',
            '2099-01-05 11:00:00-03',
            'PENDING',
            100.00,
            60
        );

        RAISE EXCEPTION
            'FAIL: Invalid appointment interval was accepted.';

    EXCEPTION
        WHEN check_violation THEN
            RAISE NOTICE
                'PASS: Invalid appointment interval rejected.';
    END;

    RAISE NOTICE 'All scheduling validation tests passed.';
END;
$$;

ROLLBACK;